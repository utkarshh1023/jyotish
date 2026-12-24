package com.consultastro.consultastro_backend.auth;

import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.AppProperties;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    /**
     * Customers and the owner have separate cookies, chosen by ?area=admin. One browser can then hold both sign-ins, and
     * neither can turn into the other. The area only picks the cookie: AuthService checks it against the account's role.
     */
    private static final String SITE_COOKIE = "ca_refresh", ADMIN_COOKIE = "ca_admin";
    private final AuthService auth;
    private final AppProperties app;

    public record Register(@NotBlank @Email @Size(max = 190) String email, @NotNull String password, @NotBlank @Size(max = 120) String fullName,
                           @Pattern(regexp = "^$|^\\+?[0-9 ()-]{7,20}$", message = "Enter a valid phone number") String phone, String language) {
    }

    public record Login(@NotBlank String email, @NotBlank String password, String code) {
    }

    public record Change(@NotBlank String currentPassword, @NotBlank String newPassword) {
    }

    public record Forgot(@NotBlank @Email String email) {
    }

    public record Reset(@NotBlank String token, @NotBlank String password) {
    }

    public record Totp(@NotBlank String password, @NotBlank String code) {
    }

    public record Profile(@NotBlank @Size(max = 120) String fullName, @Pattern(regexp = "^$|^\\+?[0-9 ()-]{7,20}$", message = "Enter a valid phone number") String phone, String language) {
    }

    @PostMapping("/register")
    ResponseEntity<?> register(@Valid @RequestBody Register r, HttpServletRequest rq) {
        return reply(auth.register(r.email(), r.password(), r.fullName(), r.phone(), r.language(), rq), false);
    }

    @PostMapping("/login")
    ResponseEntity<?> login(@Valid @RequestBody Login r, @RequestParam(defaultValue = "site") String area, HttpServletRequest rq) {
        return reply(auth.login(r.email(), r.password(), r.code(), admin(area), rq), admin(area));
    }

    @PostMapping("/refresh")
    ResponseEntity<?> refresh(@CookieValue(name = SITE_COOKIE, required = false) String site, @CookieValue(name = ADMIN_COOKIE, required = false) String owner, @RequestParam(defaultValue = "site") String area, @RequestHeader(name = "X-Requested-With", required = false) String header) {
        requireHeader(header);
        String cookie = admin(area) ? owner : site;
        if (cookie == null || cookie.isBlank()) return ResponseEntity.noContent().build(); // an ordinary visitor, which is no error
        return reply(auth.refresh(cookie, admin(area)), admin(area));
    }

    @PostMapping("/logout")
    ResponseEntity<?> logout(@CookieValue(name = SITE_COOKIE, required = false) String site, @CookieValue(name = ADMIN_COOKIE, required = false) String owner, @RequestParam(defaultValue = "site") String area, @RequestHeader(name = "X-Requested-With", required = false) String header) {
        requireHeader(header);
        auth.logout(admin(area) ? owner : site);
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie(admin(area), "", Duration.ZERO)).build();
    }

    @PostMapping("/forgot-password")
    Map<String, String> forgot(@Valid @RequestBody Forgot r) {
        auth.forgotPassword(r.email());
        return Map.of("message", "If that email has an account, a reset link is on its way.");
    }

    @PostMapping("/reset-password")
    void reset(@Valid @RequestBody Reset r) {
        auth.resetPassword(r.token(), r.password());
    }

    @GetMapping("/me")
    Map<String, Object> me(@AuthenticationPrincipal AuthUser me) {
        return auth.me(me);
    }

    @PutMapping("/me")
    Map<String, Object> profile(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody Profile p) {
        return auth.updateProfile(me, p.fullName(), p.phone(), p.language());
    }

    @PostMapping("/password")
    void password(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody Change r) {
        auth.changePassword(me, r.currentPassword(), r.newPassword());
    }

    @GetMapping("/sessions")
    List<Map<String, Object>> sessions(@AuthenticationPrincipal AuthUser me) {
        return auth.sessions(me);
    }

    @DeleteMapping("/sessions/{id}")
    void revoke(@AuthenticationPrincipal AuthUser me, @PathVariable String id) {
        auth.revoke(me.id(), id);
    }

    @GetMapping("/login-history")
    List<Map<String, Object>> history(@AuthenticationPrincipal AuthUser me) {
        return auth.loginHistory(me);
    }

    @PostMapping("/totp/start")
    Map<String, String> totpStart(@AuthenticationPrincipal AuthUser me) {
        return auth.startTotp(me);
    }

    @PostMapping("/totp/enable")
    void totpOn(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody Totp r) {
        auth.setTotp(me, r.password(), r.code(), true);
    }

    @PostMapping("/totp/disable")
    void totpOff(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody Totp r) {
        auth.setTotp(me, r.password(), r.code(), false);
    }

    private ResponseEntity<?> reply(AuthService.Session s, boolean admin) {
        var b = ResponseEntity.ok().header(HttpHeaders.CACHE_CONTROL, "no-store");
        if (s.refreshToken() != null) b.header(HttpHeaders.SET_COOKIE, cookie(admin, s.refreshToken(), Duration.ofDays(app.refreshTokenDays())));
        return b.body(Map.of("accessToken", s.accessToken(), "user", s.user()));
    }

    /** A cross-site page cannot add this header without a CORS preflight, which only our own origins pass. */
    private static void requireHeader(String h) {
        if (h == null) throw ApiException.bad("Missing X-Requested-With header");
    }

    private static boolean admin(String area) {
        return "admin".equals(area);
    }

    private String cookie(boolean admin, String value, Duration age) {
        return ResponseCookie.from(admin ? ADMIN_COOKIE : SITE_COOKIE, value).httpOnly(true).secure(app.cookieSecure()).sameSite(app.cookieSameSite()).path("/api/v1/auth").maxAge(age).build().toString();
    }
}
