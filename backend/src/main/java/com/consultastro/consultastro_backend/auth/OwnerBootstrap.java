package com.consultastro.consultastro_backend.auth;

import com.consultastro.consultastro_backend.common.AppProperties;
import com.consultastro.consultastro_backend.common.Audit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/** Creates the single owner from the environment, only while none exists. There is deliberately no endpoint for this. */
@Slf4j
@Component
@RequiredArgsConstructor
public class OwnerBootstrap implements ApplicationRunner {

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final AppProperties app;
    private final Audit audit;

    @Override
    public void run(ApplicationArguments args) {
        if (users.existsByRole(User.SUPER_ADMIN)) {
            if (app.ownerPassword() != null && !app.ownerPassword().isBlank()) log.warn("The owner already exists; OWNER_PASSWORD is ignored and can be removed from the environment.");
            return;
        }
        String email = AuthService.normalise(app.ownerEmail());
        if (email.isBlank()) {
            log.warn("No owner account exists. Set OWNER_EMAIL and OWNER_PASSWORD once and restart.");
            return;
        }
        AuthService.checkPassword(app.ownerPassword(), 12);
        User u = new User();
        u.setEmail(email);
        u.setFullName("Owner");
        u.setRole(User.SUPER_ADMIN);
        u.setPasswordHash(encoder.encode(app.ownerPassword()));
        try {
            users.saveAndFlush(u);
            audit.log(u.getId(), email, "OWNER_CREATED", "user", u.getId(), null, null);
            log.info("Owner account created. Remove OWNER_PASSWORD from the environment now.");
        } catch (DataIntegrityViolationException e) {
            throw new IllegalStateException("OWNER_EMAIL already belongs to a customer account. Use a different address.", e);
        }
    }
}
