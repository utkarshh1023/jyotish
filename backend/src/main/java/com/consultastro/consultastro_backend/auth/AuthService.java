package com.consultastro.consultastro_backend.auth;

import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.AppProperties;
import com.consultastro.consultastro_backend.common.Audit;
import com.consultastro.consultastro_backend.common.Crypto;
import com.consultastro.consultastro_backend.common.Db;
import com.consultastro.consultastro_backend.notification.Notifier;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AuthService {

    private static final int MAX_FAILURES = 5;
    private static final Duration LOCK = Duration.ofMinutes(15);
    /** Two tabs may refresh at once; the token just replaced stays valid this long. */
    private static final Duration ROTATION_GRACE = Duration.ofSeconds(30);

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final AppProperties app;
    private final Db db;
    private final Audit audit;
    private final Notifier notifier;

    public record Session(String accessToken, String refreshToken, Map<String, Object> user) {
    }

    @Transactional
    public Session register(String email, String password, String name, String phone, String language, HttpServletRequest rq) {
        checkPassword(password, 8);
        User u = new User(); // role stays CUSTOMER: the request has no say in it
        u.setEmail(normalise(email));
        u.setFullName(name.trim());
        u.setPhone(phone);
        u.setLanguage("hi".equals(language) ? "hi" : "en");
        u.setPasswordHash(encoder.encode(password));
        try {
            users.saveAndFlush(u);
        } catch (DataIntegrityViolationException e) {
            throw ApiException.conflict("An account with this email already exists. Try signing in instead.");
        }
        return open(u, rq);
    }

    /** Failures must be recorded even though the request fails, hence noRollbackFor. */
    @Transactional(noRollbackFor = ApiException.class)
    public Session login(String rawEmail, String password, String code, boolean adminArea, HttpServletRequest rq) {
        String email = normalise(rawEmail);
        User u = db.one("SELECT id FROM users WHERE email = ? FOR UPDATE", email).flatMap(r -> users.findById(Db.id(r.get("id")))).orElse(null);
        if (u == null) {
            encoder.matches(password, "$2a$12$C6UzMDM.H6dfI/f/IKcEeO7ZBpYXy4mIuI2pZ4kZ7pV0uZl8mQn3K"); // same cost whether or not the account exists
            throw fail(null, email, "UNKNOWN", rq);
        }
        if (u.getLockedUntil() != null && u.getLockedUntil().isAfter(Instant.now())) {
            record(u.getId(), email, false, "LOCKED", rq);
            throw new ApiException(HttpStatus.LOCKED, "LOCKED", "Too many failed attempts. Please try again in 15 minutes or reset your password.");
        }
        if (!encoder.matches(password, u.getPasswordHash())) {
            countFailure(u);
            throw fail(u, email, "PASSWORD", rq);
        }
        if (!u.isActive()) {
            record(u.getId(), email, false, "INACTIVE", rq);
            throw new ApiException(HttpStatus.FORBIDDEN, "INACTIVE", "This account has been deactivated. Please contact support.");
        }
        if (owner(u) != adminArea) { // only said after the right password, so it tells a stranger nothing
            record(u.getId(), email, false, "WRONG_AREA", rq);
            throw new ApiException(HttpStatus.FORBIDDEN, "WRONG_AREA", adminArea ? "This is a customer account. Only the owner can open the dashboard." : "This is the owner's account. Please use Admin login, or sign in with a customer account.");
        }
        if (u.isTotpEnabled()) {
            if (code == null || code.isBlank()) throw new ApiException(HttpStatus.UNAUTHORIZED, "TOTP_REQUIRED", "Enter the 6-digit code from your authenticator app");
            long step = Crypto.matchTotp(Crypto.decrypt(app.encryptionKey(), u.getTotpSecret()), code.trim(), Instant.now().getEpochSecond(), u.getTotpLastStep() == null ? 0 : u.getTotpLastStep());
            if (step < 0) {
                countFailure(u);
                record(u.getId(), email, false, "TOTP", rq);
                throw new ApiException(HttpStatus.UNAUTHORIZED, "TOTP_INVALID", "That code is not right, or was already used");
            }
            u.setTotpLastStep(step);
        }
        u.setFailedAttempts(0);
        u.setLockedUntil(null);
        users.saveAndFlush(u);
        record(u.getId(), email, true, null, rq);
        if (owner(u)) audit.log(u.getId(), email, "LOGIN", "user", u.getId(), null, null);
        return open(u, rq);
    }

    private static boolean owner(User u) {
        return User.SUPER_ADMIN.equals(u.getRole());
    }

    private void countFailure(User u) {
        u.setFailedAttempts(u.getFailedAttempts() + 1);
        if (u.getFailedAttempts() >= MAX_FAILURES) {
            u.setLockedUntil(Instant.now().plus(LOCK));
            u.setFailedAttempts(0);
            audit.log(u.getId(), u.getEmail(), "ACCOUNT_LOCKED", "user", u.getId(), null, null);
        }
        users.saveAndFlush(u);
    }

    private ApiException fail(User u, String email, String reason, HttpServletRequest rq) {
        record(u == null ? null : u.getId(), email, false, reason, rq);
        return new ApiException(HttpStatus.UNAUTHORIZED, "BAD_CREDENTIALS", "Email or password is incorrect");
    }

    private void record(Long id, String email, boolean ok, String reason, HttpServletRequest rq) {
        db.update("INSERT INTO login_history (user_id, email, success, reason, ip, user_agent) VALUES (?,?,?,?,?,?)", id, email, ok, reason, Audit.ip(rq), Audit.agent(rq));
    }

    private Session open(User u, HttpServletRequest rq) {
        String sid = UUID.randomUUID().toString(), refresh = Crypto.token();
        db.update("INSERT INTO user_sessions (id, user_id, refresh_hash, ip, user_agent, expires_at) VALUES (?,?,?,?,?,?)", sid, u.getId(), Crypto.sha256(refresh), Audit.ip(rq), Audit.agent(rq),
                Instant.now().plus(Duration.ofDays(app.refreshTokenDays())));
        return new Session(SecurityConfig.accessToken(app, u.getId(), sid), sid + "." + refresh, view(u));
    }

    @Transactional(noRollbackFor = ApiException.class)
    public Session refresh(String cookie, boolean adminArea) {
        ApiException expired = new ApiException(HttpStatus.UNAUTHORIZED, "SESSION_EXPIRED", "Please sign in again");
        if (cookie == null || cookie.indexOf('.') < 0) throw expired;
        String sid = cookie.substring(0, cookie.indexOf('.')), hash = Crypto.sha256(cookie.substring(cookie.indexOf('.') + 1));
        var s = db.one("SELECT * FROM user_sessions WHERE id = ? AND revoked_at IS NULL AND expires_at > UTC_TIMESTAMP(3) FOR UPDATE", sid).orElseThrow(() -> expired);
        User u = users.findById(Db.id(s.get("userId"))).filter(User::isActive).filter(x -> owner(x) == adminArea).orElseThrow(() -> expired);
        if (Crypto.same(hash, (String) s.get("refreshHash"))) {
            String next = Crypto.token();
            db.update("UPDATE user_sessions SET previous_hash = refresh_hash, refresh_hash = ?, rotated_at = UTC_TIMESTAMP(3), last_seen_at = UTC_TIMESTAMP(3) WHERE id = ?", Crypto.sha256(next), sid);
            return new Session(SecurityConfig.accessToken(app, u.getId(), sid), sid + "." + next, view(u));
        }
        if (Crypto.same(hash, (String) s.get("previousHash"))) {
            if (Db.instant(s.get("rotatedAt")).plus(ROTATION_GRACE).isAfter(Instant.now())) return new Session(SecurityConfig.accessToken(app, u.getId(), sid), null, view(u));
            revoke(u.getId(), sid); // an old token came back: treat it as stolen
            audit.log(u.getId(), u.getEmail(), "REFRESH_TOKEN_REUSED", "session", sid, null, null);
        }
        throw expired;
    }

    public void logout(String cookie) {
        if (cookie == null || cookie.indexOf('.') < 0) return;
        int dot = cookie.indexOf('.');
        String hash = Crypto.sha256(cookie.substring(dot + 1));
        // Another tab may have renewed the token a moment ago; signing out must still end the session.
        db.update("UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP(3) WHERE id = ? AND revoked_at IS NULL AND (refresh_hash = ? OR previous_hash = ?)", cookie.substring(0, dot), hash, hash);
    }

    public void revoke(long userId, String sessionId) {
        db.update("UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP(3) WHERE id = ? AND user_id = ? AND revoked_at IS NULL", sessionId, userId);
    }

    @Transactional
    public void changePassword(AuthUser me, String current, String next) {
        User u = users.findById(me.id()).orElseThrow();
        if (!encoder.matches(current, u.getPasswordHash())) throw ApiException.bad("Your current password is not right");
        checkPassword(next, User.SUPER_ADMIN.equals(u.getRole()) ? 12 : 8);
        u.setPasswordHash(encoder.encode(next));
        users.saveAndFlush(u);
        db.update("UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP(3) WHERE user_id = ? AND id <> ? AND revoked_at IS NULL", u.getId(), me.sessionId());
        audit.log("PASSWORD_CHANGED", "user", u.getId(), null, null);
    }

    @Transactional
    public void forgotPassword(String email) {
        users.findByEmail(normalise(email)).filter(User::isActive).ifPresent(u -> {
            String token = Crypto.token();
            db.update("INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?,?,?)", Crypto.sha256(token), u.getId(), Instant.now().plus(Duration.ofMinutes(30)));
            notifier.sendPrivate("PASSWORD_RESET", u.getEmail(), Map.of("name", u.getFullName(), "link", app.siteUrl() + "/reset-password#" + token));
        });
    }

    @Transactional
    public void resetPassword(String token, String next) {
        var r = db.one("SELECT user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP(3) FOR UPDATE", Crypto.sha256(token))
                .orElseThrow(() -> ApiException.bad("This link has expired or was already used. Please request a new one."));
        User u = users.findById(Db.id(r.get("userId"))).orElseThrow();
        checkPassword(next, User.SUPER_ADMIN.equals(u.getRole()) ? 12 : 8);
        u.setPasswordHash(encoder.encode(next));
        u.setLockedUntil(null);
        u.setFailedAttempts(0);
        users.saveAndFlush(u);
        db.update("UPDATE password_resets SET used_at = UTC_TIMESTAMP(3) WHERE user_id = ?", u.getId());
        db.update("UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP(3) WHERE user_id = ? AND revoked_at IS NULL", u.getId());
        audit.log(u.getId(), u.getEmail(), "PASSWORD_RESET", "user", u.getId(), null, null);
    }

    @Transactional
    public Map<String, String> startTotp(AuthUser me) {
        User u = users.findById(me.id()).orElseThrow();
        if (u.isTotpEnabled()) throw ApiException.conflict("Two-factor sign-in is already on");
        String secret = Crypto.totpSecret();
        u.setTotpSecret(Crypto.encrypt(app.encryptionKey(), secret));
        users.save(u);
        return Map.of("secret", secret, "uri", "otpauth://totp/consultASTRO:" + u.getEmail() + "?secret=" + secret + "&issuer=consultASTRO");
    }

    @Transactional
    public void setTotp(AuthUser me, String password, String code, boolean on) {
        User u = users.findById(me.id()).orElseThrow();
        if (!encoder.matches(password, u.getPasswordHash())) throw ApiException.bad("Your password is not right");
        if (u.getTotpSecret() == null) throw ApiException.bad("Start the setup first");
        long step = Crypto.matchTotp(Crypto.decrypt(app.encryptionKey(), u.getTotpSecret()), code, Instant.now().getEpochSecond(), u.getTotpLastStep() == null ? 0 : u.getTotpLastStep());
        if (step < 0) throw ApiException.bad("That code is not right");
        u.setTotpEnabled(on);
        u.setTotpLastStep(on ? step : null);
        if (!on) u.setTotpSecret(null);
        users.save(u);
        audit.log(on ? "TOTP_ENABLED" : "TOTP_DISABLED", "user", u.getId(), null, null);
    }

    public Map<String, Object> me(AuthUser me) {
        return view(users.findById(me.id()).orElseThrow());
    }

    @Transactional
    public Map<String, Object> updateProfile(AuthUser me, String name, String phone, String language) {
        User u = users.findById(me.id()).orElseThrow();
        u.setFullName(name.trim());
        u.setPhone(phone);
        u.setLanguage("hi".equals(language) ? "hi" : "en");
        return view(users.save(u));
    }

    public List<Map<String, Object>> sessions(AuthUser me) {
        return db.list("SELECT id, ip, user_agent, created_at, last_seen_at, id = ? AS current FROM user_sessions WHERE user_id = ? AND revoked_at IS NULL AND expires_at > UTC_TIMESTAMP(3) ORDER BY last_seen_at DESC", me.sessionId(), me.id());
    }

    public List<Map<String, Object>> loginHistory(AuthUser me) {
        return db.list("SELECT success, reason, ip, user_agent, created_at FROM login_history WHERE user_id = ? ORDER BY id DESC LIMIT 50", me.id());
    }

    private static Map<String, Object> view(User u) {
        return Map.of("id", u.getId(), "email", u.getEmail(), "fullName", u.getFullName(), "phone", u.getPhone() == null ? "" : u.getPhone(),
                "role", u.getRole(), "language", u.getLanguage(), "totpEnabled", u.isTotpEnabled(), "deletionRequested", u.getDeletionRequestedAt() != null);
    }

    static String normalise(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    static void checkPassword(String p, int min) {
        if (p == null || p.length() < min) throw ApiException.bad("The password needs at least " + min + " characters");
        if (p.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) throw ApiException.bad("The password can be at most 72 bytes long");
        if (p.chars().distinct().count() < 5) throw ApiException.bad("Please choose a less repetitive password");
    }
}
