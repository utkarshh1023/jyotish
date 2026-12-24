package com.consultastro.consultastro_backend.auth;

public record AuthUser(long id, String email, String role, String sessionId) {
}
