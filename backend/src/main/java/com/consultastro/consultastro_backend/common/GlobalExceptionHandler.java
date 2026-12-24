package com.consultastro.consultastro_backend.common;

import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.security.access.AccessDeniedException;

import java.util.LinkedHashMap;
import java.util.Map;

@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    public record ApiError(String code, String message, Map<String, String> fields) {
    }

    private static ResponseEntity<ApiError> reply(HttpStatus status, String code, String message, Map<String, String> fields) {
        return ResponseEntity.status(status).body(new ApiError(code, message, fields));
    }

    @ExceptionHandler(ApiException.class)
    ResponseEntity<ApiError> api(ApiException e) {
        return reply(e.status(), e.code(), e.getMessage(), Map.of());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ApiError> invalid(MethodArgumentNotValidException e) {
        Map<String, String> fields = new LinkedHashMap<>();
        e.getBindingResult().getFieldErrors().forEach(f -> fields.putIfAbsent(f.getField(), f.getDefaultMessage()));
        return reply(HttpStatus.BAD_REQUEST, "VALIDATION", "Please check the highlighted fields", fields);
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class, IllegalArgumentException.class})
    ResponseEntity<ApiError> unreadable(Exception e) {
        return reply(HttpStatus.BAD_REQUEST, "BAD_REQUEST", e instanceof IllegalArgumentException && !(e instanceof MethodArgumentTypeMismatchException)
                ? e.getMessage() : "The request could not be read", Map.of());
    }

    @ExceptionHandler(OptimisticLockingFailureException.class)
    ResponseEntity<ApiError> stale(OptimisticLockingFailureException e) {
        return reply(HttpStatus.CONFLICT, "STALE", "Someone else changed this at the same time. Reload and try again.", Map.of());
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ApiError> integrity(DataIntegrityViolationException e) {
        log.warn("Constraint refused a write: {}", e.getMostSpecificCause().getMessage());
        return reply(HttpStatus.CONFLICT, "CONFLICT", "That value is already in use, or the record is linked to other data", Map.of());
    }

    @ExceptionHandler(AccessDeniedException.class)
    ResponseEntity<ApiError> denied(AccessDeniedException e) {
        return reply(HttpStatus.FORBIDDEN, "FORBIDDEN", "You do not have access to this", Map.of());
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiError> unexpected(Exception e) {
        if (e instanceof ErrorResponse r) {
            HttpStatus s = HttpStatus.valueOf(r.getStatusCode().value());
            return reply(s, s.name(), s.getReasonPhrase(), Map.of());
        }
        log.error("Unhandled error", e);
        return reply(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL", "Something went wrong on our side. Please try again.", Map.of());
    }
}
