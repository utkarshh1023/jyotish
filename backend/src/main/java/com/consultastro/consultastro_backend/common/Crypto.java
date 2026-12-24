package com.consultastro.consultastro_backend.common;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;
import java.util.HexFormat;

public final class Crypto {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

    private Crypto() {
    }

    public static String token() {
        byte[] b = new byte[32];
        RANDOM.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    public static String sha256(String s) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    public static String hmacSha256(String key, String data) {
        return HexFormat.of().formatHex(hmac("HmacSHA256", key.getBytes(StandardCharsets.UTF_8), data.getBytes(StandardCharsets.UTF_8)));
    }

    public static boolean same(String a, String b) {
        return a != null && b != null && MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }

    public static String encrypt(String key, String plain) {
        try {
            byte[] iv = new byte[12];
            RANDOM.nextBytes(iv);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, aes(key), new GCMParameterSpec(128, iv));
            byte[] body = c.doFinal(plain.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(ByteBuffer.allocate(12 + body.length).put(iv).put(body).array());
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    public static String decrypt(String key, String sealed) {
        try {
            byte[] all = Base64.getDecoder().decode(sealed);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, aes(key), new GCMParameterSpec(128, Arrays.copyOf(all, 12)));
            return new String(c.doFinal(all, 12, all.length - 12), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("APP_ENCRYPTION_KEY does not match the stored data", e);
        }
    }

    private static SecretKeySpec aes(String key) throws GeneralSecurityException {
        return new SecretKeySpec(MessageDigest.getInstance("SHA-256").digest(key.getBytes(StandardCharsets.UTF_8)), "AES");
    }

    // ---- TOTP (RFC 6238, SHA-1, 6 digits, 30 s)

    public static String totpSecret() {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < 32; i++) s.append(B32.charAt(RANDOM.nextInt(32)));
        return s.toString();
    }

    public static String totp(String secret, long step) {
        byte[] key = new byte[secret.length() * 5 / 8];
        int buffer = 0, bits = 0, n = 0;
        for (char ch : secret.toCharArray()) {
            buffer = buffer << 5 | B32.indexOf(ch);
            bits += 5;
            if (bits >= 8) {
                bits -= 8;
                key[n++] = (byte) (buffer >> bits);
            }
        }
        byte[] h = hmac("HmacSHA1", key, ByteBuffer.allocate(8).putLong(step).array());
        int o = h[h.length - 1] & 15;
        return "%06d".formatted((ByteBuffer.wrap(h, o, 4).getInt() & 0x7fffffff) % 1_000_000);
    }

    /** Returns the matching time step, or -1. Codes at or before {@code lastStep} are refused so none works twice. */
    public static long matchTotp(String secret, String code, long nowSeconds, long lastStep) {
        for (long step = nowSeconds / 30 - 1; step <= nowSeconds / 30 + 1; step++) {
            if (step > lastStep && same(totp(secret, step), code)) return step;
        }
        return -1;
    }

    private static byte[] hmac(String algorithm, byte[] key, byte[] data) {
        try {
            Mac m = Mac.getInstance(algorithm);
            m.init(new SecretKeySpec(key, algorithm));
            return m.doFinal(data);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
