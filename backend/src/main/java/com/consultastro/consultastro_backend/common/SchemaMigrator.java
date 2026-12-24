package com.consultastro.consultastro_backend.common;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Objects;

/**
 * Applies db/migration/V{n}__{name}.sql once each, in order, under a MySQL lock so parallel instances are safe.
 * Files use Flyway's naming; replacing this class with Flyway later needs only a dependency and a baseline.
 */
@Slf4j
@Component
public class SchemaMigrator implements InitializingBean {

    private final DataSource dataSource;

    public SchemaMigrator(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    @Override
    public void afterPropertiesSet() throws Exception {
        try (Connection c = dataSource.getConnection()) {
            try (var s = c.createStatement(); var lock = s.executeQuery("SELECT GET_LOCK(CONCAT(DATABASE(), '.migrate'), 60)")) {
                if (!lock.next() || lock.getInt(1) != 1) throw new IllegalStateException("Another instance is still migrating the database");
            }
            try {
                run(c);
            } finally {
                try (var s = c.createStatement()) {
                    s.execute("SELECT RELEASE_LOCK(CONCAT(DATABASE(), '.migrate'))");
                }
            }
        }
    }

    private void run(Connection c) throws SQLException, IOException {
        try (var s = c.createStatement()) {
            s.execute("CREATE TABLE IF NOT EXISTS schema_migrations (version INT PRIMARY KEY, name VARCHAR(120) NOT NULL, checksum CHAR(64) NOT NULL, applied_at DATETIME NOT NULL)");
        }
        Resource[] files = new PathMatchingResourcePatternResolver().getResources("classpath:db/migration/V*.sql");
        Arrays.sort(files, Comparator.comparingInt(SchemaMigrator::version));
        for (Resource f : files) {
            String sum = Crypto.sha256(f.getContentAsString(StandardCharsets.UTF_8).replace("\r\n", "\n"));
            String applied = null;
            try (var ps = c.prepareStatement("SELECT checksum FROM schema_migrations WHERE version = ?")) {
                ps.setInt(1, version(f));
                try (var rs = ps.executeQuery()) {
                    if (rs.next()) applied = rs.getString(1);
                }
            }
            if (applied != null) {
                if (!applied.equals(sum)) throw new IllegalStateException(f.getFilename() + " was edited after it was applied. Add a new migration instead.");
                continue;
            }
            log.info("Applying migration {}", f.getFilename());
            ScriptUtils.executeSqlScript(c, new org.springframework.core.io.support.EncodedResource(f, StandardCharsets.UTF_8));
            try (var ps = c.prepareStatement("INSERT INTO schema_migrations VALUES (?, ?, ?, UTC_TIMESTAMP())")) {
                ps.setInt(1, version(f));
                ps.setString(2, f.getFilename());
                ps.setString(3, sum);
                ps.executeUpdate();
            }
        }
    }

    private static int version(Resource f) {
        String n = Objects.requireNonNull(f.getFilename());
        return Integer.parseInt(n.substring(1, n.indexOf("__")));
    }
}
