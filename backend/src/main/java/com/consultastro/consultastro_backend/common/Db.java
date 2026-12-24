package com.consultastro.consultastro_backend.common;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Component;

import java.sql.Statement;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Thin parameterised SQL helper for reporting and simple tables. Timestamps go in and out as UTC instants. */
@Component
@RequiredArgsConstructor
public class Db {

    private final JdbcTemplate jdbc;

    public record Page(List<Map<String, Object>> items, long total, int page, int size) {
    }

    /** Builds a WHERE clause out of the filters that were actually supplied. */
    public static final class Where {
        private final StringBuilder sql = new StringBuilder(" WHERE 1=1");
        private final List<Object> args = new ArrayList<>();

        public Where and(String condition, Object... values) {
            for (Object v : values) if (v == null || v.toString().isBlank()) return this;
            sql.append(" AND ").append(condition);
            args.addAll(List.of(values));
            return this;
        }

        public Where like(String text, String... columns) {
            if (text == null || text.isBlank()) return this;
            String q = "%" + text.trim().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            sql.append(" AND (").append(String.join(" LIKE ? OR ", columns)).append(" LIKE ?)");
            for (String ignored : columns) args.add(q);
            return this;
        }
    }

    public List<Map<String, Object>> list(String sql, Object... args) {
        return jdbc.query(sql, (rs, i) -> {
            Map<String, Object> row = new LinkedHashMap<>();
            var meta = rs.getMetaData();
            for (int c = 1; c <= meta.getColumnCount(); c++) {
                Object v = rs.getObject(c);
                if (v instanceof LocalDateTime t) v = t.toInstant(ZoneOffset.UTC);
                if (v instanceof java.sql.Timestamp t) v = t.toInstant();
                if (v instanceof java.sql.Date d) v = d.toLocalDate();
                if (v instanceof java.sql.Time t) v = t.toLocalTime();
                row.put(camel(meta.getColumnLabel(c)), v);
            }
            return row;
        }, bind(args));
    }

    public Optional<Map<String, Object>> one(String sql, Object... args) {
        return list(sql, args).stream().findFirst();
    }

    public long count(String sql, Object... args) {
        Number n = jdbc.queryForObject(sql, Number.class, bind(args));
        return n == null ? 0 : n.longValue();
    }

    public Page page(String columns, String from, Where where, String order, int page, int size) {
        int p = Math.max(0, page), s = Math.clamp(size, 1, 100);
        List<Object> args = new ArrayList<>(where.args);
        long total = count("SELECT COUNT(*) " + from + where.sql, args.toArray());
        args.add(s);
        args.add((long) p * s);
        return new Page(list("SELECT " + columns + " " + from + where.sql + " ORDER BY " + order + " LIMIT ? OFFSET ?", args.toArray()), total, p, s);
    }

    public int update(String sql, Object... args) {
        return jdbc.update(sql, bind(args));
    }

    public long insert(String sql, Object... args) {
        var key = new GeneratedKeyHolder();
        jdbc.update(c -> {
            var ps = c.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS);
            Object[] b = bind(args);
            for (int i = 0; i < b.length; i++) ps.setObject(i + 1, b[i]);
            return ps;
        }, key);
        return key.getKey() == null ? 0 : key.getKey().longValue();
    }

    public static Instant instant(Object v) {
        return (Instant) v;
    }

    public static long id(Object v) {
        return ((Number) v).longValue();
    }

    private static Object[] bind(Object[] args) {
        Object[] out = args.clone();
        for (int i = 0; i < out.length; i++) if (out[i] instanceof Instant t) out[i] = LocalDateTime.ofInstant(t, ZoneOffset.UTC);
        return out;
    }

    private static String camel(String s) {
        if (s.indexOf('_') < 0) return s;
        StringBuilder b = new StringBuilder();
        boolean up = false;
        for (char ch : s.toCharArray()) {
            if (ch == '_') up = true;
            else {
                b.append(up ? Character.toUpperCase(ch) : ch);
                up = false;
            }
        }
        return b.toString();
    }
}
