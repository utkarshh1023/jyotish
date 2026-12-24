package com.consultastro.consultastro_backend.common;

import com.consultastro.consultastro_backend.auth.AuthUser;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;

/**
 * Append-only log. Every row carries the hash of the row before it, so editing or deleting one directly in the
 * database is detectable. The API only ever reads or appends.
 */
@Service
@RequiredArgsConstructor
public class Audit {

    private final Db db;
    private final JsonMapper json;

    @Transactional
    public void log(String action, String entity, Object id, Object before, Object after) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        AuthUser user = auth != null && auth.getPrincipal() instanceof AuthUser u ? u : null;
        log(user == null ? null : user.id(), user == null ? "system" : user.email(), action, entity, id, before, after);
    }

    @Transactional
    public void log(Long actorId, String actor, String action, String entity, Object id, Object before, Object after) {
        HttpServletRequest rq = request();
        String b = before == null ? null : json.writeValueAsString(before), a = after == null ? null : json.writeValueAsString(after);
        String prev = (String) db.one("SELECT last_hash FROM audit_chain WHERE id = 1 FOR UPDATE").orElseThrow().get("lastHash");
        Instant now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
        String entityId = id == null ? null : id.toString();
        String hash = hash(prev, now, actor, action, entity, entityId, b, a);
        db.update("INSERT INTO audit_logs (actor_id, actor, action, entity, entity_id, before_json, after_json, ip, user_agent, created_at, prev_hash, hash) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                actorId, actor, action, entity, entityId, b, a, ip(rq), agent(rq), now, prev, hash);
        db.update("UPDATE audit_chain SET last_hash = ? WHERE id = 1", hash);
    }

    /** Recomputes the whole chain; returns the id of the first damaged row, if any. */
    @Transactional(readOnly = true)
    public Map<String, Object> verify() {
        String prev = "0".repeat(64);
        long last = 0, checked = 0;
        while (true) {
            var rows = db.list("SELECT * FROM audit_logs WHERE id > ? ORDER BY id LIMIT 1000", last);
            if (rows.isEmpty()) break;
            for (var r : rows) {
                last = Db.id(r.get("id"));
                String expect = hash(prev, Db.instant(r.get("createdAt")), (String) r.get("actor"), (String) r.get("action"), (String) r.get("entity"),
                        (String) r.get("entityId"), (String) r.get("beforeJson"), (String) r.get("afterJson"));
                if (!prev.equals(r.get("prevHash")) || !expect.equals(r.get("hash"))) return Map.of("intact", false, "firstDamagedId", last);
                prev = expect;
                checked++;
            }
        }
        boolean end = prev.equals(db.one("SELECT last_hash FROM audit_chain WHERE id = 1").orElseThrow().get("lastHash"));
        return Map.of("intact", end, "checked", checked);
    }

    private static String hash(String prev, Instant at, Object... parts) {
        StringBuilder s = new StringBuilder(prev).append('|').append(at.toEpochMilli());
        for (Object p : parts) s.append('|').append(p == null ? "-1" : p.toString().length() + ":" + p);
        return Crypto.sha256(s.toString());
    }

    public static HttpServletRequest request() {
        return RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes a ? a.getRequest() : null;
    }

    public static String ip(HttpServletRequest rq) {
        return rq == null ? null : rq.getRemoteAddr();
    }

    public static String agent(HttpServletRequest rq) {
        String a = rq == null ? null : rq.getHeader("User-Agent");
        return a == null || a.length() <= 255 ? a : a.substring(0, 255);
    }
}
