package com.consultastro.consultastro_backend.notification;

import com.consultastro.consultastro_backend.common.AppProperties;
import com.consultastro.consultastro_backend.content.Settings;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Sends one email, through Resend when its key is set, otherwise through a mailbox such as Gmail. */
@Component
public class Mailer {

    private final AppProperties app;
    private final Settings settings;
    private final RestClient http;
    private final JavaMailSenderImpl smtp = new JavaMailSenderImpl();

    public Mailer(AppProperties app, Settings settings) {
        this.app = app;
        this.settings = settings;
        var f = new JdkClientHttpRequestFactory();
        f.setReadTimeout(Duration.ofSeconds(15));
        this.http = RestClient.builder().requestFactory(f).build();
        var m = app.mail();
        smtp.setHost(m.host());
        smtp.setPort(m.port());
        smtp.setUsername(m.username());
        smtp.setPassword(m.password());
        smtp.setDefaultEncoding("UTF-8");
        var p = smtp.getJavaMailProperties();
        boolean local = "localhost".equals(m.host());
        p.put("mail.smtp.auth", "true");
        p.put("mail.smtp.ssl.enable", String.valueOf(m.port() == 465));
        p.put("mail.smtp.starttls.enable", "true");
        p.put("mail.smtp.starttls.required", String.valueOf(!local && m.port() != 465)); // never send the password in the clear
        for (String k : List.of("connectiontimeout", "timeout", "writetimeout")) p.put("mail.smtp." + k, "15000");
    }

    public boolean ready() {
        return app.resend().ready() || app.mail().ready();
    }

    /** The address customers see, or null while email is off. */
    public String from() {
        return app.resend().ready() ? app.resend().from() : app.mail().ready() ? app.mail().username() : null;
    }

    public String brand() {
        return settings.get("site").path("brand").asString("consultASTRO");
    }

    public String via() {
        return app.resend().ready() ? "RESEND" : app.mail().ready() ? "MAILBOX" : "OFF";
    }

    public void send(String to, String subject, String text, String html) {
        String title = subject == null ? "" : subject.replaceAll("[\\r\\n]+", " "), replyTo = settings.get("site").path("email").asString("");
        if (app.resend().ready()) {
            Map<String, Object> body = new HashMap<>(Map.of("from", app.resend().from(), "to", List.of(to), "subject", title, "text", text, "html", html));
            if (!replyTo.isBlank()) body.put("reply_to", replyTo);
            http.post().uri(app.resend().baseUrl() + "/emails").header(HttpHeaders.AUTHORIZATION, "Bearer " + app.resend().apiKey()).contentType(MediaType.APPLICATION_JSON).body(body).retrieve().toBodilessEntity();
            return;
        }
        if (!app.mail().ready()) throw new IllegalStateException("Email is not configured");
        try {
            var message = smtp.createMimeMessage();
            var h = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            h.setFrom(app.mail().username(), brand());
            h.setTo(to);
            if (!replyTo.isBlank()) h.setReplyTo(replyTo);
            h.setSubject(title);
            h.setText(text, html);
            smtp.send(message);
        } catch (MailAuthenticationException e) {
            throw new IllegalStateException("The mail server refused EMAIL_USERNAME or EMAIL_APP_PASSWORD. Gmail needs a 16-letter app password, not the normal password.");
        } catch (jakarta.mail.MessagingException | java.io.UnsupportedEncodingException e) {
            throw new IllegalStateException(e.getMessage(), e);
        }
    }
}
