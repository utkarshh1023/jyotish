package com.consultastro.consultastro_backend.common;

import org.springframework.http.HttpStatus;

/** A failure whose message is safe to show to the person using the site. */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String code;

    public ApiException(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public static ApiException notFound(String what) {
        return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", what + " was not found");
    }

    public static ApiException bad(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, "BAD_REQUEST", message);
    }

    public static ApiException conflict(String message) {
        return new ApiException(HttpStatus.CONFLICT, "CONFLICT", message);
    }

    public static ApiException notConfigured(String what) {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "NOT_CONFIGURED", what + " is not configured on this server yet");
    }

    public HttpStatus status() {
        return status;
    }

    public String code() {
        return code;
    }
}
