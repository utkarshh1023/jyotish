package com.consultastro.consultastro_backend.auth;

import com.consultastro.consultastro_backend.common.AppProperties;
import com.consultastro.consultastro_backend.common.Db;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.OncePerRequestFilter;

import javax.crypto.SecretKey;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;

@Configuration
@EnableConfigurationProperties(AppProperties.class)
public class SecurityConfig {

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    /** Turns off Spring's generated default user; sign-in goes through AuthService only. */
    @Bean
    UserDetailsService noDefaultUser() {
        return name -> {
            throw new UsernameNotFoundException(name);
        };
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(AppProperties app) {
        CorsConfiguration c = new CorsConfiguration();
        c.setAllowedOrigins(app.corsOrigins().stream().map(String::trim).toList());
        c.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE"));
        c.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Requested-With"));
        c.setAllowCredentials(true);
        c.setMaxAge(3600L);
        var source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", c);
        return source;
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http, AppProperties app, Db db) throws Exception {
        return http
                // API calls authenticate with a bearer header, which a forged cross-site form cannot send. The two endpoints
                // that rely on the refresh cookie additionally demand a custom header (see AuthController).
                .csrf(c -> c.disable())
                .cors(c -> {
                })
                .formLogin(f -> f.disable()).httpBasic(b -> b.disable()).logout(l -> l.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(h -> h.contentSecurityPolicy(p -> p.policyDirectives("default-src 'none'; frame-ancestors 'none'")))
                .authorizeHttpRequests(a -> a
                        .requestMatchers("/api/v1/admin/**").hasRole(User.SUPER_ADMIN)
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/register", "/api/v1/auth/login", "/api/v1/auth/refresh", "/api/v1/auth/logout",
                                "/api/v1/auth/forgot-password", "/api/v1/auth/reset-password").permitAll()
                        .requestMatchers("/api/v1/public/**", "/api/v1/kundli/**", "/api/v1/payment/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/services", "/api/v1/services/*", "/api/v1/media/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/bookings").permitAll()
                        .requestMatchers("/error").permitAll()
                        .anyRequest().authenticated())
                .exceptionHandling(e -> e
                        .authenticationEntryPoint((rq, rs, x) -> write(rs, 401, "UNAUTHENTICATED", "Please sign in"))
                        .accessDeniedHandler((rq, rs, x) -> write(rs, 403, "FORBIDDEN", "You do not have access to this")))
                .addFilterBefore(new TokenFilter(app, db), UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    private static void write(HttpServletResponse rs, int status, String code, String message) throws IOException {
        rs.setStatus(status);
        rs.setContentType("application/json");
        rs.getWriter().write("{\"code\":\"" + code + "\",\"message\":\"" + message + "\",\"fields\":{}}");
    }

    static SecretKey key(AppProperties app) {
        return Keys.hmacShaKeyFor(app.jwtSecret().getBytes(StandardCharsets.UTF_8));
    }

    static String accessToken(AppProperties app, long userId, String sessionId) {
        Instant now = Instant.now();
        return Jwts.builder().subject(Long.toString(userId)).claim("sid", sessionId).issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(app.accessTokenMinutes() * 60L))).signWith(key(app)).compact();
    }

    /** The token only names a session. Role and status are read from the database every time, so revoking takes effect at once. */
    private static final class TokenFilter extends OncePerRequestFilter {
        private final SecretKey key;
        private final Db db;

        TokenFilter(AppProperties app, Db db) {
            this.key = key(app);
            this.db = db;
        }

        @Override
        protected void doFilterInternal(HttpServletRequest rq, HttpServletResponse rs, FilterChain chain) throws ServletException, IOException {
            String h = rq.getHeader("Authorization");
            if (h != null && h.startsWith("Bearer ")) {
                try {
                    var claims = Jwts.parser().verifyWith(key).build().parseSignedClaims(h.substring(7)).getPayload();
                    db.one("SELECT u.id, u.email, u.role FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND u.id = ? AND u.active = 1 AND s.revoked_at IS NULL AND s.expires_at > UTC_TIMESTAMP(3)",
                            claims.get("sid", String.class), Long.parseLong(claims.getSubject())).ifPresent(u -> {
                        var user = new AuthUser(Db.id(u.get("id")), (String) u.get("email"), (String) u.get("role"), claims.get("sid", String.class));
                        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(user, null, List.of(new SimpleGrantedAuthority("ROLE_" + user.role()))));
                    });
                } catch (JwtException | IllegalArgumentException ignored) {
                    // An unusable token is the same as no token.
                }
            }
            chain.doFilter(rq, rs);
        }
    }
}
