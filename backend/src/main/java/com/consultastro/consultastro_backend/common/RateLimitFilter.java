package com.consultastro.consultastro_backend.common;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/** Per-address, per-minute limits. Counters live in this process; use a shared store if the API ever runs on several instances. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 50)
public class RateLimitFilter extends OncePerRequestFilter {

    private final Map<String, AtomicInteger> hits = new ConcurrentHashMap<>();
    private final boolean enabled;
    private volatile long window;

    public RateLimitFilter(@Value("${app.rate-limit:true}") boolean enabled) {
        this.enabled = enabled;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest rq, HttpServletResponse rs, FilterChain chain) throws ServletException, IOException {
        String path = rq.getRequestURI();
        int limit = path.contains("/webhook/") ? 600
                : path.startsWith("/api/v1/auth/refresh") ? 60
                : path.startsWith("/api/v1/auth/") && rq.getMethod().equals("POST") ? 10
                : path.startsWith("/api/v1/ai/") ? 20
                : path.startsWith("/api/v1/kundli/") ? 40
                : path.equals("/api/v1/bookings") || path.equals("/api/v1/public/contact") || path.equals("/api/v1/public/newsletter") ? 10
                : 300;
        long now = System.currentTimeMillis() / 60000;
        if (now != window) {
            window = now;
            hits.clear();
        }
        String key = limit == 300 ? "general" : path;
        if (enabled && hits.computeIfAbsent(rq.getRemoteAddr() + ' ' + key, k -> new AtomicInteger()).incrementAndGet() > limit) {
            rs.setStatus(429);
            rs.setHeader("Retry-After", "60");
            rs.setContentType("application/json");
            rs.getWriter().write("{\"code\":\"RATE_LIMITED\",\"message\":\"Too many requests. Please wait a minute and try again.\",\"fields\":{}}");
            return;
        }
        chain.doFilter(rq, rs);
    }
}
