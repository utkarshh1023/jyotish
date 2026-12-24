package com.consultastro.consultastro_backend.common;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

@ConfigurationProperties("app")
public record AppProperties(String jwtSecret, String encryptionKey, int accessTokenMinutes, int refreshTokenDays,
                            boolean cookieSecure, String cookieSameSite, List<String> corsOrigins, String siteUrl,
                            String ownerEmail, String ownerPassword, String proxySecret,
                            Razorpay razorpay, Stripe stripe, Ai ai, Resend resend, Mail mail, Whatsapp whatsapp) {

    public AppProperties {
        if (jwtSecret == null || jwtSecret.length() < 32) throw new IllegalStateException("JWT_SECRET must be at least 32 characters");
        if (encryptionKey == null || encryptionKey.length() < 32) throw new IllegalStateException("APP_ENCRYPTION_KEY must be at least 32 characters");
    }

    public record Razorpay(String keyId, String keySecret, String webhookSecret, String baseUrl) {
        public Razorpay { // a space picked up while copying a key would make every payment fail
            keyId = trim(keyId);
            keySecret = trim(keySecret);
            webhookSecret = trim(webhookSecret);
        }

        public boolean ready() {
            return set(keyId) && set(keySecret);
        }
    }

    public record Stripe(String secretKey, String webhookSecret, String baseUrl) {
        public boolean ready() {
            return set(secretKey);
        }
    }

    public record Ai(String anthropicKey, String anthropicUrl, String openaiKey, String openaiUrl) {
        public boolean ready(String provider) {
            return set("openai".equals(provider) ? openaiKey : anthropicKey);
        }
    }

    public record Resend(String apiKey, String from, String baseUrl) {
        public boolean ready() {
            return set(apiKey) && set(from);
        }
    }

    /** An ordinary mailbox. Gmail shows app passwords in groups of four; the spaces are not part of the password. */
    public record Mail(String host, int port, String username, String password) {
        public Mail {
            host = trim(host);
            username = trim(username);
            password = password == null ? null : password.replaceAll("\\s", "");
        }

        public boolean ready() {
            return set(host) && set(username) && set(password);
        }
    }

    public record Whatsapp(String token, String phoneId, String baseUrl) {
        public boolean ready() {
            return set(token) && set(phoneId);
        }
    }

    private static String trim(String s) {
        return s == null ? null : s.trim();
    }

    private static boolean set(String s) {
        return s != null && !s.isBlank();
    }
}
