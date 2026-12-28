package com.consultastro.consultastro_backend.auth;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.UnsupportedJwtException;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** GHSA-j78m-9g88-c867: jjwt unpacks compressed encrypted tokens without a limit. Ours are signed only, so such a token must be turned away unopened. */
class EncryptedTokenTest {

    @Test
    void aCompressedEncryptedTokenIsRefusedBeforeItIsUnpacked() {
        var enc = Jwts.ENC.A256GCM.key().build();
        String bomb = Jwts.builder().subject("0".repeat(20_000_000)).compressWith(Jwts.ZIP.DEF).encryptWith(enc, Jwts.ENC.A256GCM).compact();
        assertTrue(bomb.length() < 100_000, "small to send, large to open");
        var signing = Keys.hmacShaKeyFor("a-signing-key-of-at-least-32-bytes!!".getBytes(StandardCharsets.UTF_8));
        assertThrows(UnsupportedJwtException.class, () -> Jwts.parser().verifyWith(signing).build().parseSignedClaims(bomb));
    }
}
