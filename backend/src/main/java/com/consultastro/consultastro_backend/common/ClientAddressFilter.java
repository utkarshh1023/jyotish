package com.consultastro.consultastro_backend.common;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/** The site's own proxy reports the visitor's address. It is believed only together with the shared secret. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 40)
@RequiredArgsConstructor
public class ClientAddressFilter extends OncePerRequestFilter {

    private final AppProperties app;

    @Override
    protected void doFilterInternal(HttpServletRequest rq, HttpServletResponse rs, FilterChain chain) throws ServletException, IOException {
        String ip = rq.getHeader("X-Client-Ip"), secret = app.proxySecret();
        if (ip != null && ip.length() <= 45 && secret != null && !secret.isBlank() && Crypto.same(secret, rq.getHeader("X-Proxy-Secret"))) {
            rq = new HttpServletRequestWrapper(rq) {
                @Override
                public String getRemoteAddr() {
                    return ip;
                }
            };
        }
        chain.doFilter(rq, rs);
    }
}
