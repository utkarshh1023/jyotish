package com.consultastro.consultastro_backend.notification;

import com.consultastro.consultastro_backend.common.AppProperties;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class EmailTest {

    @Test
    void whatCustomersTypeIsNeverTreatedAsHtml() {
        Map<String, String> rows = new LinkedHashMap<>(Map.of("Consultation", "<img src=x>"));
        String page = EmailPage.of("Brand", "https://site.example", "Namaste <script>alert(1)</script>,\n\nLine one\nline two https://site.example/reset#t", rows, "View my booking", "/dashboard/bookings");
        assertFalse(page.contains("<script>") || page.contains("<img"));
        assertTrue(page.contains("Line one<br>line two"));
        assertTrue(page.contains("<a href=\"https://site.example/reset#t\""));
        assertTrue(page.contains("https://site.example/dashboard/bookings"));
    }

    @Test
    void anAppPasswordWorksAsGoogleShowsIt() {
        var mail = new AppProperties.Mail("smtp.gmail.com", 587, " owner@gmail.com ", "abcd efgh ijkl mnop");
        assertEquals("abcdefghijklmnop", mail.password());
        assertEquals("owner@gmail.com", mail.username());
        assertTrue(mail.ready());
        assertFalse(new AppProperties.Mail("smtp.gmail.com", 587, "owner@gmail.com", "").ready());
    }
}
