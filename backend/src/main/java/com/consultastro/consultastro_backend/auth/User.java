package com.consultastro.consultastro_backend.auth;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "users")
@Getter
@Setter
public class User {
    public static final String CUSTOMER = "CUSTOMER", ASTROLOGER = "ASTROLOGER", SUPER_ADMIN = "SUPER_ADMIN";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String email;
    private String passwordHash;
    private String fullName;
    private String phone;
    /** Written once at insert. No code path or endpoint can change it afterwards. */
    @Column(updatable = false)
    private String role = CUSTOMER;
    private String language = "en";
    private boolean active = true;
    private int failedAttempts;
    private Instant lockedUntil;
    private String totpSecret;
    private boolean totpEnabled;
    private Long totpLastStep;
    private Instant deletionRequestedAt;
    @Column(updatable = false)
    private Instant createdAt = Instant.now();
}
