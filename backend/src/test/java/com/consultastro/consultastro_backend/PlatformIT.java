package com.consultastro.consultastro_backend;

import com.consultastro.consultastro_backend.common.Crypto;
import com.consultastro.consultastro_backend.common.Db;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.DriverManager;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Runs the whole API over HTTP against a real MySQL that starts as a copy of the first release's database.
 * Razorpay, Stripe and the AI provider are local stubs: these tests prove our side of each contract, not theirs.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class PlatformIT {

    static final String OWNER = "owner@example.com", OWNER_PW = "Correct-Horse-9-Battery", RZP = "rzp_secret_for_tests", HOOK = "hook_secret_for_tests", STRIPE_HOOK = "whsec_for_tests";
    static final JsonMapper JSON = JsonMapper.builder().build();
    static final HttpClient HTTP = HttpClient.newHttpClient();
    static final AtomicInteger ORDERS = new AtomicInteger();
    static volatile int refundStatus = 200;
    static volatile String lastAiBody = "", lastOrder = "";
    static volatile boolean keysRefused;
    static volatile String captured = "[]";

    @LocalServerPort
    int port;
    @Autowired
    Db db;

    record Res(int status, JsonNode body, HttpResponse<String> raw) {
        Res ok() {
            assertEquals(2, status / 100, () -> raw.uri() + " -> " + status + " " + raw.body());
            return this;
        }
    }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) throws Exception {
        String host = System.getenv().getOrDefault("TEST_DB_HOST", "localhost:3306"), user = System.getenv().getOrDefault("TEST_DB_USER", "astro"), pw = System.getenv().getOrDefault("TEST_DB_PASSWORD", "astro_test_pw");
        String base = "jdbc:mysql://" + host + "/", opts = "?useSSL=false&allowPublicKeyRetrieval=true";
        try (var c = DriverManager.getConnection(base + opts, user, pw); var s = c.createStatement()) {
            s.execute("DROP DATABASE IF EXISTS astro_test");
            s.execute("CREATE DATABASE astro_test CHARACTER SET utf8mb4");
            s.execute("USE astro_test");
            s.execute("CREATE TABLE admins (id BIGINT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL, email VARCHAR(255) NOT NULL UNIQUE, password VARCHAR(255) NOT NULL, role VARCHAR(255) NOT NULL)");
            s.execute("INSERT INTO admins VALUES (1,'Admin','admin@consultastro.com','$2a$10$x','ADMIN')");
            s.execute("CREATE TABLE services (id BIGINT AUTO_INCREMENT PRIMARY KEY, active BIT(1), created_at DATETIME(6), description TEXT, duration INT NOT NULL, image_url VARCHAR(255), price DECIMAL(38,2) NOT NULL, title VARCHAR(255) NOT NULL)");
            s.execute("INSERT INTO services VALUES (1,1,NOW(),'Old text',60,'career.jpg',999.00,'Career Consultation'),(2,1,NOW(),'Old text',60,'marriage.jpg',1499.00,'Marriage Consultation')");
            s.execute("CREATE TABLE bookings (id BIGINT AUTO_INCREMENT PRIMARY KEY, birth_place VARCHAR(255), birth_time TIME(6), booking_status VARCHAR(255), created_at DATETIME(6), date_of_birth DATE, email VARCHAR(255), full_name VARCHAR(255), payment_status VARCHAR(255), phone VARCHAR(255), qualification VARCHAR(255), question TEXT, service_id BIGINT, FOREIGN KEY (service_id) REFERENCES services(id))");
            s.execute("INSERT INTO bookings VALUES (1,'Patna','10:00:00','CONFIRMED',NOW(),'1990-01-01','old@example.com','पुराना ग्राहक','PAID','9999999999','BA','?',1)");
        }
        HttpServer stub = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        stub.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        stub.createContext("/", x -> {
            String path = x.getRequestURI().getPath(), in = new String(x.getRequestBody().readAllBytes(), StandardCharsets.UTF_8), out = "{}";
            int code = 200;
            if (path.equals("/v1/orders") && keysRefused) code = 401;
            else if (path.equals("/v1/orders") && x.getRequestMethod().equals("GET")) out = "{\"items\":[]}";
            else if (path.equals("/v1/orders") && !(lastOrder = in).isEmpty()) out = "{\"id\":\"order_" + ORDERS.incrementAndGet() + "\"}";
            else if (path.endsWith("/payments")) out = "{\"items\":" + captured + "}";
            else if (path.endsWith("/refund")) {
                code = refundStatus;
                out = "{\"id\":\"rfnd_" + JSON.readTree(in).at("/notes/refund_id").asString() + "\",\"status\":\"processed\"}";
            } else if (path.equals("/v1/checkout/sessions")) out = "{\"id\":\"cs_1\",\"url\":\"https://checkout.stripe.com/c/cs_1\"}";
            else if (path.equals("/v1/checkout/sessions/cs_1")) out = "{\"id\":\"cs_1\",\"payment_status\":\"unpaid\"}";
            else if (path.equals("/v1/messages")) {
                lastAiBody = in;
                out = "{\"content\":[{\"type\":\"text\",\"text\":\"नमस्ते, your Moon is calculated.\"}],\"usage\":{\"input_tokens\":1000,\"output_tokens\":200}}";
            }
            byte[] b = out.getBytes(StandardCharsets.UTF_8);
            x.getResponseHeaders().add("Content-Type", "application/json");
            x.sendResponseHeaders(code, b.length);
            x.getResponseBody().write(b);
            x.close();
        });
        stub.start();
        String url = "http://localhost:" + stub.getAddress().getPort();
        Map<String, Object> p = new HashMap<>(Map.of("spring.datasource.url", base + "astro_test" + opts, "spring.datasource.username", user, "spring.datasource.password", pw,
                "app.jwt-secret", "test-secret-test-secret-test-secret-1234", "app.encryption-key", "test-key-test-key-test-key-test-key-1234", "app.owner-email", OWNER, "app.owner-password", OWNER_PW, "app.rate-limit", "false"));
        p.putAll(Map.of("app.razorpay.base-url", url, "app.razorpay.key-id", "rzp_test_x", "app.razorpay.key-secret", RZP, "app.razorpay.webhook-secret", HOOK,
                "app.stripe.base-url", url, "app.stripe.secret-key", "sk_test_x", "app.stripe.webhook-secret", STRIPE_HOOK, "app.ai.anthropic-url", url, "app.ai.anthropic-key", "k"));
        p.forEach((k, v) -> r.add(k, () -> v));
    }

    // ---------------------------------------------------------------- helpers

    Res call(String method, String path, Object body, String token, String... headers) {
        try {
            var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path)).header("Content-Type", "application/json")
                    .method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body instanceof String s ? s : JSON.writeValueAsString(body)));
            if (token != null) b.header("Authorization", "Bearer " + token);
            if (headers.length > 0) b.headers(headers);
            var r = HTTP.send(b.build(), HttpResponse.BodyHandlers.ofString());
            JsonNode j = null;
            if (!r.body().isBlank() && "{[".indexOf(r.body().charAt(0)) >= 0) j = JSON.readTree(r.body());
            return new Res(r.statusCode(), j, r);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    static String ownerToken;

    String owner() {
        if (ownerToken == null) ownerToken = call("POST", "/auth/login?area=admin", Map.of("email", OWNER, "password", OWNER_PW), null).ok().body().path("accessToken").asString();
        return ownerToken;
    }

    String customer(String email) {
        Res r = call("POST", "/auth/register", Map.of("email", email, "password", "sunrise-2026", "fullName", "Asha"), null);
        if (r.status() == 409) r = call("POST", "/auth/login", Map.of("email", email, "password", "sunrise-2026"), null);
        return r.ok().body().path("accessToken").asString();
    }

    Map<String, Object> booking(long service) {
        return new HashMap<>(Map.of("serviceId", service, "fullName", "=HYPERLINK(1)", "email", "guest@example.com", "phone", "+91 90000 00000", "dateOfBirth", "1992-05-04", "birthTime", "06:30", "birthPlace", "Buxar", "question", "?"));
    }

    Res book(Map<String, Object> b, String token) {
        return call("POST", "/bookings", b, token);
    }

    String order(JsonNode b) {
        return call("POST", "/payment/create-order", Map.of("bookingId", b.path("bookingId").asLong(), "bookingToken", b.path("bookingToken").asString()), null).ok().body().path("orderId").asString();
    }

    Res verify(String order, String payment, String signature) {
        return call("POST", "/payment/verify", Map.of("razorpayOrderId", order, "razorpayPaymentId", payment, "razorpaySignature", signature), null);
    }

    Res hook(String body, String id) {
        return call("POST", "/payment/webhook/razorpay", body, null, "X-Razorpay-Signature", Crypto.hmacSha256(HOOK, body), "x-razorpay-event-id", id);
    }

    String status(JsonNode b) {
        return (String) db.one("SELECT CONCAT(payment_status, '/', booking_status) AS s FROM bookings WHERE id = ?", b.path("bookingId").asLong()).orElseThrow().get("s");
    }

    // ---------------------------------------------------------------- tests

    @Test
    @Order(1)
    void upgradesTheOldDatabaseWithoutLosingData() {
        var old = db.one("SELECT full_name, price, service_name, payment_status FROM bookings WHERE id = 1").orElseThrow();
        assertEquals("पुराना ग्राहक", old.get("fullName"));
        assertEquals("999.00", old.get("price").toString());
        assertEquals("Career Consultation", old.get("serviceName"));
        assertEquals(1, db.count("SELECT COUNT(*) FROM admins"));
        assertEquals(2, call("GET", "/services", null, null).ok().body().size());
        assertEquals(401, call("POST", "/auth/login", Map.of("email", "admin@consultastro.com", "password", "admin123"), null).status(), "the old public default login must be dead");
        assertNotEquals(200, call("POST", "/admin/login", Map.of("email", "admin@consultastro.com", "password", "admin123"), null).status());
    }

    @Test
    @Order(2)
    void thereIsExactlyOneOwnerAndNobodyCanBecomeAnother() {
        Res sneaky = call("POST", "/auth/register", Map.of("email", "eve@example.com", "password", "sunrise-2026", "fullName", "Eve", "role", "SUPER_ADMIN", "active", true), null).ok();
        assertEquals("CUSTOMER", sneaky.body().at("/user/role").asString());
        String eve = sneaky.body().path("accessToken").asString();
        call("PUT", "/auth/me", Map.of("fullName", "Eve", "role", "SUPER_ADMIN"), eve).ok();
        assertEquals("CUSTOMER", call("GET", "/auth/me", null, eve).body().path("role").asString());
        for (String p : List.of("/admin/dashboard?from=2026-01-01&to=2026-01-02", "/admin/customers", "/admin/payments", "/admin/bookings", "/admin/services", "/admin/settings/ai", "/admin/audit", "/admin/media", "/admin/reports/payments?from=2026-01-01&to=2026-01-02")) {
            assertEquals(403, call("GET", p, null, eve).status(), p);
            assertEquals(401, call("GET", p, null, null).status(), p);
            assertEquals(200, call("GET", p, null, owner()).status(), p);
        }
        assertThrows(Exception.class, () -> db.update("UPDATE users SET role = 'SUPER_ADMIN' WHERE email = 'eve@example.com'"), "the database itself must refuse a second owner");
        assertEquals(1, db.count("SELECT COUNT(*) FROM users WHERE role = 'SUPER_ADMIN'"));
    }

    @Test
    @Order(3)
    void sessionsRotateRevokeAndLock() {
        Res login = call("POST", "/auth/register", Map.of("email", "session@example.com", "password", "sunrise-2026", "fullName", "S"), null).ok();
        String set = login.raw().headers().firstValue("set-cookie").orElseThrow(), cookie = set.split(";")[0];
        assertTrue(set.contains("HttpOnly") && set.contains("Secure") && set.contains("SameSite=Lax"), set);
        assertEquals(400, call("POST", "/auth/refresh", null, null, "Cookie", cookie).status(), "needs the custom header");
        assertEquals(204, call("POST", "/auth/refresh", null, null, "X-Requested-With", "web").status(), "a visitor without a session");
        Res second = call("POST", "/auth/refresh", null, null, "Cookie", cookie, "X-Requested-With", "web").ok();
        String access = second.body().path("accessToken").asString();
        assertEquals(200, call("GET", "/auth/me", null, access).status());
        db.update("UPDATE user_sessions SET rotated_at = UTC_TIMESTAMP(3) - INTERVAL 5 MINUTE");
        assertEquals(401, call("POST", "/auth/refresh", null, null, "Cookie", cookie, "X-Requested-With", "web").status(), "a replayed old token");
        assertEquals(401, call("GET", "/auth/me", null, access).status(), "must also kill the live session");

        for (int i = 0; i < 5; i++) assertEquals(401, call("POST", "/auth/login", Map.of("email", "session@example.com", "password", "wrong"), null).status());
        assertEquals(423, call("POST", "/auth/login", Map.of("email", "session@example.com", "password", "sunrise-2026"), null).status());
        assertEquals(5, db.count("SELECT COUNT(*) FROM login_history WHERE email = 'session@example.com' AND success = 0 AND reason = 'PASSWORD'"));
    }

    @Test
    @Order(3)
    void ownerAndCustomerSignInsNeverMix() {
        String[] web = {"X-Requested-With", "web"};
        Map<String, Object> eve = Map.of("email", "eve@example.com", "password", "sunrise-2026"), own = Map.of("email", OWNER, "password", OWNER_PW);
        assertEquals("WRONG_AREA", call("POST", "/auth/login", own, null).body().path("code").asString(), "the owner cannot enter through the customer page");
        assertEquals("WRONG_AREA", call("POST", "/auth/login?area=admin", eve, null).body().path("code").asString(), "a customer cannot enter through the admin page");
        assertTrue(call("POST", "/auth/login", own, null).raw().headers().firstValue("set-cookie").isEmpty());
        assertEquals("BAD_CREDENTIALS", call("POST", "/auth/login", Map.of("email", OWNER, "password", "wrong"), null).body().path("code").asString(), "a wrong password must not reveal whose account it is");

        String site = call("POST", "/auth/login", eve, null).ok().raw().headers().firstValue("set-cookie").orElseThrow().split(";")[0];
        String admin = call("POST", "/auth/login?area=admin", own, null).ok().raw().headers().firstValue("set-cookie").orElseThrow().split(";")[0];
        String both = site + "; " + admin;
        assertEquals("CUSTOMER", call("POST", "/auth/refresh", null, null, "Cookie", both, web[0], web[1]).ok().body().at("/user/role").asString());
        assertEquals("SUPER_ADMIN", call("POST", "/auth/refresh?area=admin", null, null, "Cookie", both, web[0], web[1]).ok().body().at("/user/role").asString());
        // An owner session put into the customer cookie, as older versions did, is refused, and the other way round.
        String value = admin.substring(admin.indexOf('=') + 1), eveValue = site.substring(site.indexOf('=') + 1);
        assertEquals(401, call("POST", "/auth/refresh", null, null, "Cookie", "ca_refresh=" + value, web[0], web[1]).status());
        assertEquals(401, call("POST", "/auth/refresh?area=admin", null, null, "Cookie", "ca_admin=" + eveValue, web[0], web[1]).status());
        // Signing out as the customer, even with the token another tab has just renewed, ends that session only.
        call("POST", "/auth/logout", null, null, "Cookie", both, web[0], web[1]);
        assertEquals(401, call("POST", "/auth/refresh", null, null, "Cookie", both, web[0], web[1]).status());
        assertEquals(200, call("POST", "/auth/refresh?area=admin", null, null, "Cookie", both, web[0], web[1]).status());
    }

    @Test
    @Order(4)
    void twoFactorIsRequiredOnceEnabledAndCodesWorkOnce() {
        String t = customer("totp@example.com"), secret = call("POST", "/auth/totp/start", null, t).ok().body().path("secret").asString();
        long step = Instant.now().getEpochSecond() / 30;
        call("POST", "/auth/totp/enable", Map.of("password", "sunrise-2026", "code", Crypto.totp(secret, step)), t).ok();
        assertEquals("TOTP_REQUIRED", call("POST", "/auth/login", Map.of("email", "totp@example.com", "password", "sunrise-2026"), null).body().path("code").asString());
        assertEquals("TOTP_INVALID", call("POST", "/auth/login", Map.of("email", "totp@example.com", "password", "sunrise-2026", "code", Crypto.totp(secret, step)), null).body().path("code").asString(), "already used");
        call("POST", "/auth/login", Map.of("email", "totp@example.com", "password", "sunrise-2026", "code", Crypto.totp(secret, step + 1)), null).ok();
        assertEquals("287082", Crypto.totp("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 1), "RFC 6238 test vector");
    }

    @Test
    @Order(5)
    void paymentsCannotBeFakedOrMovedBetweenBookings() {
        JsonNode cheap = book(booking(1), null).ok().body(), dear = book(booking(2), null).ok().body();
        assertEquals(404, call("POST", "/payment/create-order", Map.of("bookingId", cheap.path("bookingId").asLong()), null).status(), "needs the booking token");
        assertEquals(404, call("POST", "/payment/create-order", Map.of("bookingId", cheap.path("bookingId").asLong(), "bookingToken", dear.path("bookingToken").asString()), null).status());
        String order = order(cheap);
        assertEquals(400, verify(order, "pay_1", "0".repeat(64)).status());
        assertEquals("PENDING/PENDING", status(cheap));
        verify(order, "pay_1", Crypto.hmacSha256(RZP, order + "|pay_1")).ok();
        assertEquals("PAID/CONFIRMED", status(cheap));
        assertEquals("PENDING/PENDING", status(dear), "paying the cheap one must not touch the other");
        verify(order, "pay_1", Crypto.hmacSha256(RZP, order + "|pay_1")).ok();
        assertEquals(1, db.count("SELECT COUNT(*) FROM audit_logs WHERE action = 'PAYMENT_SUCCESS'"), "verifying twice changes nothing");
        assertEquals(1, db.count("SELECT COUNT(*) FROM notifications WHERE code = 'PAYMENT_CONFIRMED' AND channel = 'EMAIL' AND recipient = 'guest@example.com' AND booking_id = ?", cheap.path("bookingId").asLong()), "one confirmation email, to the customer");

        String o2 = order(dear);
        String wrong = "{\"event\":\"payment.captured\",\"payload\":{\"payment\":{\"entity\":{\"id\":\"pay_2\",\"order_id\":\"" + o2 + "\",\"amount\":100,\"currency\":\"INR\"}}}}";
        assertEquals(400, call("POST", "/payment/webhook/razorpay", wrong, null, "X-Razorpay-Signature", "bad").status());
        assertEquals(409, hook(wrong, "evt_1").status(), "amount mismatch");
        assertEquals("PENDING/PENDING", status(dear));
        String right = wrong.replace("\"amount\":100", "\"amount\":149900");
        hook(right, "evt_2").ok();
        hook(right, "evt_2").ok();
        assertEquals("PAID/CONFIRMED", status(dear));
        assertEquals(1, db.count("SELECT COUNT(*) FROM payment_events WHERE event_id = 'evt_2'"));
        for (String m : List.of("PUT", "PATCH")) assertNotEquals(200, call(m, "/admin/payments/1", Map.of("status", "SUCCESS"), owner()).status());
    }

    @Test
    @Order(80)
    void homePageSettingsGrowWithoutLosingTheOwnersChoices() {
        db.update("INSERT INTO settings (name, value) VALUES ('homepage', ?) ON DUPLICATE KEY UPDATE value = VALUES(value)",
                "{\"banner\":{},\"hero\":{\"title\":\"Mine\"},\"sections\":[{\"id\":\"faq\",\"enabled\":false}],\"copy\":{\"cta\":{\"title\":\"Kept\"}}}");
        JsonNode h = call("GET", "/public/site", null, null).ok().body().path("homepage");
        assertEquals("Mine", h.at("/hero/title").asString());
        assertTrue(h.at("/hero/ctas").size() > 0);
        assertEquals("faq", h.at("/sections/0/id").asString());
        assertFalse(h.at("/sections/0/enabled").asBoolean());
        assertEquals(15, h.path("sections").size());
        assertEquals("Kept", h.at("/copy/cta/title").asString());
        assertEquals(4, h.at("/copy/journey/steps").size());
        ((tools.jackson.databind.node.ObjectNode) h.at("/copy/cta")).put("to", "javascript:alert(1)");
        assertEquals(400, call("PUT", "/admin/settings/homepage", h, owner()).status());
        ((tools.jackson.databind.node.ObjectNode) h.at("/copy/cta")).put("to", "/kundli");
        call("PUT", "/admin/settings/homepage", h, owner()).ok();
    }

    @Test
    @Order(81)
    void newsletter() {
        call("POST", "/public/newsletter", Map.of("email", "Reader@Example.com", "language", "hi"), null).ok();
        call("POST", "/public/newsletter", Map.of("email", "reader@example.com"), null).ok();
        assertEquals(400, call("POST", "/public/newsletter", Map.of("email", "nope"), null).status());
        assertEquals(401, call("GET", "/admin/subscribers", null, null).status());
        JsonNode l = call("GET", "/admin/subscribers", null, owner()).ok().body();
        assertEquals(1, l.path("total").asInt());
        call("DELETE", "/admin/subscribers/" + l.at("/items/0/id").asLong(), null, owner()).ok();
        assertEquals(0, call("GET", "/admin/subscribers", null, owner()).ok().body().path("total").asInt());
    }

    @Test
    @Order(90) // last, because other tests count every payment
    void anUnfinishedPaymentCanBeResumedButNeverPaidTwice() {
        db.update("UPDATE astrologers SET active = 0"); // so that a booking needs no time
        String asha = customer("resume@example.com");
        JsonNode b = book(booking(1), asha).ok().body();
        var again = Map.of("bookingId", b.path("bookingId").asLong());
        String first = call("POST", "/payment/create-order", again, asha).ok().body().path("orderId").asString();
        JsonNode sent = JSON.readTree(lastOrder);
        assertEquals("automatic", sent.at("/payment/capture").asString(), "nobody has to capture payments by hand");
        assertEquals(sent.path("amount").asLong(), db.count("SELECT amount_minor FROM payments WHERE provider_order_id = ?", first));
        assertNotEquals(first, call("POST", "/payment/create-order", again, asha).ok().body().path("orderId").asString());
        assertEquals(404, call("POST", "/payment/create-order", again, customer("stranger@example.com")).status(), "only the person who booked");
        // The money arrived but the browser never told us: asking to pay again finds it instead of charging twice.
        captured = "[{\"id\":\"pay_found\",\"status\":\"captured\",\"amount\":" + sent.path("amount").asLong() + ",\"currency\":\"INR\"}]";
        try {
            assertEquals(409, call("POST", "/payment/create-order", again, asha).status());
        } finally {
            captured = "[]";
        }
        assertEquals("PAID/CONFIRMED", status(b));
    }

    @Test
    @Order(91) // last, because other tests count every payment
    void ownerSeesWhetherTheKeysWork() {
        db.update("UPDATE astrologers SET active = 0"); // so that a booking needs no time
        assertEquals("TEST", call("GET", "/admin/payments/setup", null, owner()).ok().body().path("state").asString());
        String asha = customer("resume@example.com");
        JsonNode b = book(booking(1), asha).ok().body();
        keysRefused = true;
        try {
            assertEquals("REJECTED", call("GET", "/admin/payments/setup", null, owner()).ok().body().path("state").asString());
            assertEquals("GATEWAY_KEYS", call("POST", "/payment/create-order", Map.of("bookingId", b.path("bookingId").asLong()), asha).body().path("code").asString());
        } finally {
            keysRefused = false;
        }
    }

    @Test
    @Order(6)
    void refundsGoThroughTheProvider() {
        long id = db.count("SELECT id FROM payments WHERE amount_minor = 149900 AND status = 'SUCCESS'");
        assertEquals(400, call("POST", "/admin/payments/" + id + "/refund", Map.of("amountMinor", 999999, "reason", "x"), owner()).status());
        refundStatus = 400;
        assertEquals("REFUND_REFUSED", call("POST", "/admin/payments/" + id + "/refund", Map.of("amountMinor", 49900, "reason", "Late"), owner()).body().path("code").asString());
        assertEquals("SUCCESS", db.one("SELECT status FROM payments WHERE id = ?", id).orElseThrow().get("status"));
        refundStatus = 500;
        assertEquals("REFUND_UNCONFIRMED", call("POST", "/admin/payments/" + id + "/refund", Map.of("amountMinor", 49900, "reason", "Late"), owner()).body().path("code").asString());
        refundStatus = 200;
        assertEquals(409, call("POST", "/admin/payments/" + id + "/refund", Map.of("reason", "again"), owner()).status(), "never two at once");
        long refund = db.count("SELECT MAX(id) FROM refunds");
        String done = "{\"event\":\"refund.processed\",\"payload\":{\"refund\":{\"entity\":{\"id\":\"rfnd_late\",\"notes\":{\"refund_id\":\"" + refund + "\"}}}}}";
        hook(done, "evt_r1").ok();
        hook(done, "evt_r2").ok();
        var p = db.one("SELECT status, refunded_minor FROM payments WHERE id = ?", id).orElseThrow();
        assertEquals("PARTIALLY_REFUNDED", p.get("status"));
        assertEquals(49900L, p.get("refundedMinor"));
        call("POST", "/admin/payments/" + id + "/refund", Map.of("reason", "rest"), owner()).ok();
        assertEquals("REFUNDED", db.one("SELECT status FROM payments WHERE id = ?", id).orElseThrow().get("status"));
    }

    @Test
    @Order(7)
    void twentyPeopleCannotTakeTheSameSlot() throws Exception {
        long who = call("POST", "/admin/astrologers", Map.of("name", "Test Astrologer", "timezone", "Asia/Kolkata", "active", true, "hours", List.of(Map.of("weekday", 1, "startTime", "10:00", "endTime", "13:00"))), owner()).ok().body().path("id").asLong();
        LocalDate monday = LocalDate.now(ZoneId.of("Asia/Kolkata")).with(TemporalAdjusters.next(DayOfWeek.MONDAY)).plusWeeks(1);
        String url = "/public/slots?serviceId=1&astrologerId=" + who + "&date=" + monday;
        JsonNode slots = call("GET", url, null, null).ok().body();
        assertEquals(5, slots.size(), "10:00 to 12:00 every half hour for a 60 minute service");
        assertEquals(400, book(booking(1), null).status(), "a live service needs a time once someone is bookable");
        String time = slots.get(1).asString();
        AtomicInteger won = new AtomicInteger(), lost = new AtomicInteger();
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 20; i++) pool.submit(() -> {
                var b = booking(1);
                b.putAll(Map.of("astrologerId", who, "startsAt", time));
                int s = book(b, null).status();
                if (s == 200) won.incrementAndGet();
                if (s == 409) lost.incrementAndGet(); // anything else, such as a deadlock 500, fails the count below
            });
        }
        assertEquals(1, won.get());
        assertEquals(19, lost.get());
        assertEquals(2, call("GET", url, null, null).body().size(), "overlapping times disappear too");

        db.update("UPDATE bookings SET hold_until = UTC_TIMESTAMP(3) - INTERVAL 1 MINUTE WHERE astrologer_id = ?", who);
        var b = booking(1);
        b.putAll(Map.of("astrologerId", who, "startsAt", time));
        String me = customer("asha@example.com");
        JsonNode mine = book(b, me).ok().body(); // the unpaid hold ran out, so the time is free again
        long id = mine.path("bookingId").asLong();
        assertEquals(404, call("POST", "/me/bookings/" + id + "/cancel", null, customer("other@example.com")).status(), "someone else's booking");
        call("POST", "/me/bookings/" + id + "/reschedule", Map.of("startsAt", slots.get(3).asString()), me).ok();
        call("POST", "/me/bookings/" + id + "/cancel", null, me).ok();
        assertEquals(5, call("GET", url, null, null).body().size());
        var outside = booking(1);
        outside.putAll(Map.of("astrologerId", who, "startsAt", Instant.parse(time).plusSeconds(5 * 3600).toString()));
        assertEquals(409, book(outside, null).status(), "outside working hours");
        db.update("UPDATE astrologers SET active = 0");
    }

    @Test
    @Order(8)
    void priceChangesAreLiveButHistoryIsFrozen() {
        JsonNode before = book(booking(1), null).ok().body();
        Map<String, Object> s = new HashMap<>(Map.of("title", "Career Consultation", "slug", "career", "description", "d", "category", "Career", "listPrice", 2000, "discountPercent", 10, "duration", 60, "deliveryType", "LIVE", "active", true));
        call("PUT", "/admin/services/1", s, owner()).ok();
        assertEquals(1800, call("GET", "/services/1", null, null).body().path("price").asDouble());
        assertEquals("999.00", db.one("SELECT price FROM bookings WHERE id = ?", before.path("bookingId").asLong()).orElseThrow().get("price").toString());

        call("POST", "/admin/coupons", Map.of("code", "diwali", "kind", "PERCENT", "amount", 50, "minPurchase", 0, "usageLimit", 1, "active", true), owner()).ok();
        var b = booking(1);
        b.put("couponCode", "DIWALI");
        assertEquals(900, book(b, null).ok().body().path("servicePrice").asDouble());
        assertEquals(400, book(b, null).status(), "used up");
        call("POST", "/admin/coupons", Map.of("code", "GIFT", "kind", "PERCENT", "amount", 100, "minPurchase", 0, "active", true), owner()).ok();
        b.put("couponCode", "gift");
        JsonNode free = book(b, null).ok().body();
        assertFalse(free.path("paymentRequired").asBoolean());
        assertEquals("NOT_REQUIRED/CONFIRMED", status(free));
    }

    @Test
    @Order(9)
    void stripeWebhookIsVerifiedAndTimeBound() {
        db.update("UPDATE services SET price_usd = 25 WHERE id = 1");
        JsonNode b = book(booking(1), null).ok().body();
        assertTrue(call("POST", "/payment/create-order", Map.of("bookingId", b.path("bookingId").asLong(), "bookingToken", b.path("bookingToken").asString(), "provider", "STRIPE"), null).ok().body().path("url").asString().startsWith("https://checkout.stripe.com"));
        String body = "{\"id\":\"evt_s1\",\"type\":\"checkout.session.completed\",\"data\":{\"object\":{\"id\":\"cs_1\",\"payment_status\":\"paid\",\"payment_intent\":\"pi_1\",\"amount_total\":2250,\"currency\":\"usd\"}}}";
        long now = Instant.now().getEpochSecond();
        assertEquals(400, call("POST", "/payment/webhook/stripe", body, null, "Stripe-Signature", "t=" + (now - 900) + ",v1=" + Crypto.hmacSha256(STRIPE_HOOK, (now - 900) + "." + body)).status(), "old signature");
        call("POST", "/payment/webhook/stripe", body, null, "Stripe-Signature", "t=" + now + ",v1=" + Crypto.hmacSha256(STRIPE_HOOK, now + "." + body)).ok();
        assertEquals("PAID/CONFIRMED", status(b));
    }

    @Test
    @Order(10)
    void lostCallbackIsRecoveredByAskingRazorpay() {
        JsonNode b = book(booking(2), null).ok().body();
        String o = order(b);
        captured = "[{\"id\":\"pay_9\",\"status\":\"captured\",\"amount\":149900,\"currency\":\"INR\"}]";
        assertEquals("PAID", call("POST", "/payment/status", Map.of("bookingId", b.path("bookingId").asLong(), "bookingToken", b.path("bookingToken").asString()), null).ok().body().path("paymentStatus").asString(), o);
        captured = "[]";
    }

    @Test
    @Order(11)
    void kundliAndPlaces() {
        assertEquals("Buxar", call("GET", "/public/places?q=buxar", null, null).ok().body().get(0).path("name").asString());
        assertEquals("Lucknow", call("GET", "/public/places?q=" + java.net.URLEncoder.encode("लखनऊ", StandardCharsets.UTF_8), null, null).ok().body().get(0).path("name").asString());
        Map<String, Object> birth = Map.of("date", "1990-08-15", "time", "10:30", "latitude", 28.65195, "longitude", 77.23149, "timezone", "Asia/Kolkata");
        JsonNode a = call("POST", "/kundli/calculate", birth, null).ok().body(), again = call("POST", "/kundli/calculate", birth, null).ok().body();
        assertEquals(a, again, "same input, same output");
        assertEquals(9, a.path("planets").size());
        assertEquals(3, a.path("currentDasha").size());
        assertEquals(8, call("POST", "/kundli/match", Map.of("groom", birth, "bride", birth), null).ok().body().path("kootas").size());
        assertEquals(400, call("POST", "/kundli/calculate", Map.of("date", "1990-08-15"), null).status());
        var bad = new HashMap<>(birth);
        bad.put("timezone", "Mars/Base");
        assertEquals(400, call("POST", "/kundli/calculate", bad, null).status());
    }

    @Test
    @Order(12)
    void aiUsesTheCalculatedChartAndStaysPrivate() {
        String a = customer("asha@example.com"), eve = customer("other@example.com");
        long profile = call("POST", "/me/birth-profiles", Map.of("label", "Me", "birthDate", "1990-08-15", "birthTime", "10:30", "place", "Delhi", "latitude", 28.65, "longitude", 77.23, "timezone", "Asia/Kolkata"), a).ok().body().path("id").asLong();
        assertEquals(401, call("POST", "/ai/ask", Map.of("question", "hi"), null).status());
        assertEquals(404, call("POST", "/ai/ask", Map.of("question", "hi", "birthProfileId", profile), eve).status());
        call("POST", "/admin/ai/documents", Map.of("title", "Saturn guide", "content", "Saturn teaches patience through steady work.", "enabled", true), owner()).ok();
        JsonNode r = call("POST", "/ai/ask", Map.of("question", "What does Saturn mean for my career?", "birthProfileId", profile, "language", "hi"), a).ok().body();
        JsonNode sent = JSON.readTree(lastAiBody);
        String system = sent.path("system").asString();
        assertTrue(system.contains("CHART") && system.contains("Lagna") && system.contains("currentDasha") && system.contains("Hindi") && system.contains("Rules that always apply"));
        assertTrue(system.contains("Saturn teaches patience"), "knowledge base passage is retrieved");
        long c = r.path("conversationId").asLong();
        call("POST", "/ai/ask", Map.of("question", "And next year?", "conversationId", c), a).ok();
        assertEquals(3, JSON.readTree(lastAiBody).path("messages").size(), "earlier turns are remembered");
        assertEquals(404, call("GET", "/me/conversations/" + c, null, eve).status());
        assertEquals(4, call("GET", "/me/conversations/" + c, null, a).body().path("messages").size());
        call("POST", "/ai/report", Map.of("birthProfileId", profile, "topic", "career"), a).ok();
        assertEquals("consultastro-1.0.0", db.one("SELECT engine_version FROM astrology_reports").orElseThrow().get("engineVersion"));

        JsonNode cfg = call("GET", "/admin/settings/ai", null, owner()).ok().body();
        ((tools.jackson.databind.node.ObjectNode) cfg).put("dailyLimit", 3);
        call("PUT", "/admin/settings/ai", cfg, owner()).ok();
        assertEquals(429, call("POST", "/ai/ask", Map.of("question", "more"), a).status());
        assertFalse(call("GET", "/admin/ai/overview", null, owner()).raw().body().contains("Saturn mean"), "owner view must not leak questions");
    }

    @Test
    @Order(13)
    void contentCanBeScheduledVersionedAndRedirected() {
        Map<String, Object> art = new HashMap<>(Map.of("slug", "shani", "title", "Shani", "body", "<p>one</p>", "status", "PUBLISHED", "tags", "saturn, dasha", "category", "Grahas", "publishAt", Instant.now().plusSeconds(3600).toString()));
        long id = call("POST", "/admin/content/articles", art, owner()).ok().body().path("id").asLong();
        assertEquals(404, call("GET", "/public/articles/shani", null, null).status(), "scheduled, not live yet");
        art.put("publishAt", Instant.now().minusSeconds(60).toString());
        art.put("slug", "shani-dev");
        art.put("body", "<p>two</p>");
        call("PUT", "/admin/content/articles/" + id, art, owner()).ok();
        assertEquals("<p>two</p>", call("GET", "/public/articles/shani-dev", null, null).ok().body().path("body").asString());
        assertEquals("/articles/shani-dev", call("GET", "/public/redirect?path=/articles/shani", null, null).ok().body().path("toPath").asString());
        assertEquals(1, call("GET", "/public/articles?tag=dasha&q=shani", null, null).ok().body().at("/page/total").asInt());
        assertTrue(call("GET", "/public/sitemap.xml", null, null).raw().body().contains("/articles/shani-dev"));
        call("POST", "/admin/content/articles/" + id + "/restore/1", null, owner()).ok();
        assertEquals("<p>one</p>", call("GET", "/admin/content/articles/" + id, null, owner()).body().path("body").asString());
        art.put("version", 1);
        assertEquals(409, call("PUT", "/admin/content/articles/" + id, art, owner()).status(), "stale edit");
    }

    @Test
    @Order(14)
    void uploadsAreCheckedByContent() throws Exception {
        assertEquals(400, upload("x.png", "<script>alert(1)</script>".getBytes()).statusCode());
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(900, 500, BufferedImage.TYPE_INT_RGB), "png", out);
        var r = upload("sky.png", out.toByteArray());
        assertEquals(200, r.statusCode(), r.body());
        String url = JSON.readTree(r.body()).path("url").asString().replace("/api/v1", "");
        var img = call("GET", url + "?size=small", null, null).raw();
        assertEquals("image/png", img.headers().firstValue("content-type").orElseThrow());
        assertEquals("nosniff", img.headers().firstValue("x-content-type-options").orElseThrow());
    }

    HttpResponse<String> upload(String name, byte[] data) throws Exception {
        var b = new ByteArrayOutputStream();
        b.write(("--b\r\nContent-Disposition: form-data; name=\"file\"; filename=\"" + name + "\"\r\nContent-Type: image/png\r\n\r\n").getBytes());
        b.write(data);
        b.write("\r\n--b--\r\n".getBytes());
        return HTTP.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/admin/media")).header("Authorization", "Bearer " + owner()).header("Content-Type", "multipart/form-data; boundary=b").POST(HttpRequest.BodyPublishers.ofByteArray(b.toByteArray())).build(), HttpResponse.BodyHandlers.ofString());
    }

    @Test
    @Order(15)
    void dashboardMatchesTheLedgerAndExportsAreSafe() {
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Kolkata"));
        String range = "from=" + today.minusDays(6) + "&to=" + today;
        JsonNode d = call("GET", "/admin/dashboard?" + range, null, owner()).ok().body();
        long inr = 0;
        for (JsonNode m : d.path("money")) if (m.path("currency").asString().equals("INR")) inr = m.path("gross").asLong();
        assertEquals(99900 + 149900 + 149900, inr);
        double series = 0;
        for (JsonNode x : d.path("revenueSeries")) series += x.path("value").asDouble();
        assertEquals(inr / 100.0, series, 0.001);
        String csv = call("GET", "/admin/reports/bookings/csv?" + range, null, owner()).ok().raw().body();
        assertTrue(csv.contains("\"'=HYPERLINK(1)\""), "spreadsheet formulas typed by customers are defused");
    }

    @Test
    @Order(16)
    void erasingACustomerKeepsTheMoneyTrail() {
        String a = customer("asha@example.com");
        long id = call("GET", "/auth/me", null, a).body().path("id").asLong();
        assertEquals(409, call("POST", "/admin/customers/" + id + "/erase", null, owner()).status(), "only on request");
        call("POST", "/me/deletion-request", null, a).ok();
        call("POST", "/admin/customers/" + id + "/erase", null, owner()).ok();
        assertEquals(401, call("GET", "/auth/me", null, a).status());
        assertEquals(0, db.count("SELECT COUNT(*) FROM ai_conversations WHERE user_id = ?", id));
        assertTrue(db.count("SELECT COUNT(*) FROM bookings WHERE user_id = ? AND birth_place IS NULL", id) > 0);
    }

    @Test
    @Order(17)
    void auditChainDetectsTampering() {
        assertTrue(call("GET", "/admin/audit/verify", null, owner()).ok().body().path("intact").asBoolean());
        db.update("UPDATE audit_logs SET after_json = '{}' WHERE action = 'PAYMENT_SUCCESS' LIMIT 1");
        JsonNode v = call("GET", "/admin/audit/verify", null, owner()).ok().body();
        assertFalse(v.path("intact").asBoolean());
        assertTrue(v.path("firstDamagedId").asLong() > 0);
    }

    @Test
    @Order(18)
    void notificationsWaitForConfigurationInsteadOfPretending() throws Exception {
        for (int i = 0; i < 40 && db.count("SELECT COUNT(*) FROM notifications WHERE status = 'SKIPPED'") == 0; i++) Thread.sleep(1000);
        assertTrue(db.count("SELECT COUNT(*) FROM notifications WHERE status = 'SKIPPED' AND error LIKE '%not configured'") > 0);
        assertEquals(0, db.count("SELECT COUNT(*) FROM notifications WHERE status = 'SENT'"));
        assertEquals("OFF", call("GET", "/admin/notifications/setup", null, owner()).ok().body().path("via").asString());
        assertEquals(400, call("POST", "/admin/notifications/test", Map.of("to", "me@example.com"), owner()).status());
        assertNotEquals(200, call("POST", "/admin/notifications/test", Map.of("to", "me@example.com"), customer("eve@example.com")).status());
    }
}
