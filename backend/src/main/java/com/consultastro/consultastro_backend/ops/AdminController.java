package com.consultastro.consultastro_backend.ops;

import com.consultastro.consultastro_backend.auth.AuthUser;
import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.Audit;
import com.consultastro.consultastro_backend.common.Db;
import com.consultastro.consultastro_backend.content.ContentService;
import com.consultastro.consultastro_backend.content.Settings;
import com.consultastro.consultastro_backend.notification.Mailer;
import com.consultastro.consultastro_backend.notification.Notifier;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.*;

/** Owner endpoints that are mostly reads or single-table edits. Access is enforced once, in SecurityConfig, for /api/v1/admin/**. */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class AdminController {

    /** Business days are Indian days. */
    private static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");
    private final Db db;
    private final Audit audit;
    private final Settings settings;
    private final ContentService content;
    private final Notifier notifier;
    private final Mailer mailer;

    // ------------------------------------------------------------ dashboard

    @GetMapping("/admin/dashboard")
    public Map<String, Object> dashboard(@RequestParam LocalDate from, @RequestParam LocalDate to) {
        if (to.isBefore(from)) throw ApiException.bad("The end date is before the start date");
        Instant a = from.atStartOfDay(INDIA).toInstant(), b = to.plusDays(1).atStartOfDay(INDIA).toInstant();
        long days = ChronoUnit.DAYS.between(from, to) + 1;
        String unit = days <= 31 ? "%Y-%m-%d" : days <= 182 ? "%x-W%v" : days <= 1100 ? "%Y-%m" : "%Y";
        String bucket = "DATE_FORMAT(CONVERT_TZ({c},'+00:00','+05:30'),'" + unit + "')";
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("customers", db.one("SELECT COUNT(*) AS total, COALESCE(SUM(created_at >= ? AND created_at < ?),0) AS fresh FROM users WHERE role = 'CUSTOMER'", a, b).orElseThrow());
        out.put("bookings", db.one("SELECT COUNT(*) AS total, COALESCE(SUM(booking_status='PENDING'),0) AS pending, COALESCE(SUM(booking_status='CONFIRMED'),0) AS confirmed, COALESCE(SUM(booking_status='COMPLETED'),0) AS completed, COALESCE(SUM(booking_status='CANCELLED'),0) AS cancelled, COALESCE(SUM(booking_status='NEEDS_RESCHEDULE'),0) AS needs_reschedule, COALESCE(SUM(payment_status IN ('PAID','PARTIALLY_REFUNDED','REFUNDED')),0) AS paid FROM bookings WHERE created_at >= ? AND created_at < ?", a, b).orElseThrow());
        out.put("money", db.list("SELECT currency, SUM(amount_minor) AS gross, COUNT(*) AS payments FROM payments WHERE paid_at >= ? AND paid_at < ? GROUP BY currency", a, b));
        out.put("refunds", db.list("SELECT p.currency, SUM(r.amount_minor) AS total, COUNT(*) AS refunds FROM refunds r JOIN payments p ON p.id = r.payment_id WHERE r.status = 'PROCESSED' AND r.processed_at >= ? AND r.processed_at < ? GROUP BY p.currency", a, b));
        out.put("openPayments", db.count("SELECT COUNT(*) FROM payments WHERE status IN ('CREATED','PENDING') AND created_at >= ? AND created_at < ?", a, b));
        out.put("aiCalls", db.count("SELECT COUNT(*) FROM ai_usage WHERE error IS NULL AND kind <> 'sandbox' AND created_at >= ? AND created_at < ?", a, b));
        out.put("revenueSeries", db.list("SELECT " + bucket.replace("{c}", "paid_at") + " AS period, SUM(amount_minor)/100 AS value FROM payments WHERE currency = 'INR' AND paid_at >= ? AND paid_at < ? GROUP BY period ORDER BY period", a, b));
        out.put("bookingSeries", db.list("SELECT " + bucket.replace("{c}", "created_at") + " AS period, COUNT(*) AS value FROM bookings WHERE created_at >= ? AND created_at < ? GROUP BY period ORDER BY period", a, b));
        out.put("customerSeries", db.list("SELECT " + bucket.replace("{c}", "created_at") + " AS period, COUNT(*) AS value FROM users WHERE role = 'CUSTOMER' AND created_at >= ? AND created_at < ? GROUP BY period ORDER BY period", a, b));
        out.put("services", db.list("SELECT service_name AS name, COUNT(*) AS bookings, SUM(IF(payment_status IN ('PAID','PARTIALLY_REFUNDED'), price, 0)) AS revenue FROM bookings WHERE created_at >= ? AND created_at < ? GROUP BY service_name ORDER BY bookings DESC LIMIT 8", a, b));
        out.put("attention", Map.of("messages", db.count("SELECT COUNT(*) FROM support_messages WHERE handled = 0"), "deletions", db.count("SELECT COUNT(*) FROM users WHERE deletion_requested_at IS NOT NULL AND active = 1"),
                "failedNotifications", db.count("SELECT COUNT(*) FROM notifications WHERE status = 'FAILED' AND created_at > UTC_TIMESTAMP(3) - INTERVAL 7 DAY"), "pendingRefunds", db.count("SELECT COUNT(*) FROM refunds WHERE status = 'PENDING'")));
        return out;
    }

    // ------------------------------------------------------------ customers

    @GetMapping("/admin/customers")
    public Db.Page customers(@RequestParam(required = false) String q, @RequestParam(required = false) Boolean active, @RequestParam(required = false) Boolean deletionRequested, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        var where = new Db.Where().and("u.role = 'CUSTOMER'").like(q, "u.full_name", "u.email", "u.phone").and("u.active = ?", active).and("(u.deletion_requested_at IS NOT NULL) = ?", deletionRequested);
        return db.page("u.id, u.full_name, u.email, u.phone, u.active, u.language, u.created_at, u.deletion_requested_at, (SELECT COUNT(*) FROM bookings b WHERE b.user_id = u.id) AS bookings", "FROM users u", where, "u.id DESC", page, size);
    }

    @GetMapping("/admin/customers/{id}")
    public Map<String, Object> customer(@PathVariable long id) {
        var u = db.one("SELECT id, full_name, email, phone, active, language, created_at, deletion_requested_at FROM users WHERE id = ? AND role = 'CUSTOMER'", id).orElseThrow(() -> ApiException.notFound("This customer"));
        u.put("bookings", db.list("SELECT id, service_name, price, booking_status, payment_status, starts_at, created_at FROM bookings WHERE user_id = ? ORDER BY id DESC", id));
        u.put("payments", db.list("SELECT p.id, p.amount_minor, p.refunded_minor, p.currency, p.status, p.paid_at FROM payments p JOIN bookings b ON b.id = p.booking_id WHERE b.user_id = ? ORDER BY p.id DESC", id));
        u.put("support", db.list("SELECT id, message, handled, created_at FROM support_messages WHERE email = ? ORDER BY id DESC", u.get("email")));
        return u;
    }

    public record Active(boolean active) {
    }

    @PatchMapping("/admin/customers/{id}/active")
    @Transactional
    public void setActive(@PathVariable long id, @RequestBody Active a) {
        if (db.update("UPDATE users SET active = ? WHERE id = ? AND role = 'CUSTOMER'", a.active(), id) == 0) throw ApiException.notFound("This customer");
        if (!a.active()) db.update("UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP(3) WHERE user_id = ? AND revoked_at IS NULL", id);
        audit.log(a.active() ? "CUSTOMER_REACTIVATED" : "CUSTOMER_DEACTIVATED", "user", id, null, null);
    }

    /** Erases personal data but keeps the money records the business must retain. */
    @PostMapping("/admin/customers/{id}/erase")
    @Transactional
    public void erase(@PathVariable long id) {
        var u = db.one("SELECT email, deletion_requested_at FROM users WHERE id = ? AND role = 'CUSTOMER' FOR UPDATE", id).orElseThrow(() -> ApiException.notFound("This customer"));
        if (u.get("deletionRequestedAt") == null) throw ApiException.conflict("The customer has not asked for deletion");
        db.update("DELETE FROM astrology_reports WHERE user_id = ?", id);
        db.update("DELETE FROM ai_conversations WHERE user_id = ?", id);
        db.update("DELETE FROM birth_profiles WHERE user_id = ?", id);
        db.update("DELETE FROM login_history WHERE user_id = ?", id);
        db.update("DELETE FROM user_sessions WHERE user_id = ?", id);
        db.update("DELETE FROM support_messages WHERE email = ?", u.get("email"));
        db.update("DELETE FROM newsletter_subscribers WHERE email = ?", u.get("email"));
        db.update("DELETE n FROM notifications n LEFT JOIN bookings b ON b.id = n.booking_id WHERE b.user_id = ? OR n.recipient = ?", id, u.get("email"));
        db.update("UPDATE bookings SET full_name = 'Deleted customer', email = '', phone = '', date_of_birth = NULL, birth_time = NULL, birth_place = NULL, qualification = NULL, question = NULL, internal_notes = NULL, access_hash = NULL WHERE user_id = ?", id);
        db.update("UPDATE users SET email = CONCAT('deleted-', id, '@invalid'), full_name = 'Deleted customer', phone = NULL, password_hash = 'x', active = 0, totp_secret = NULL, totp_enabled = 0 WHERE id = ?", id);
        audit.log("CUSTOMER_ERASED", "user", id, null, null);
    }

    @PostMapping("/me/deletion-request")
    public void requestDeletion(@AuthenticationPrincipal AuthUser me) {
        db.update("UPDATE users SET deletion_requested_at = UTC_TIMESTAMP(3) WHERE id = ? AND role = 'CUSTOMER'", me.id());
    }

    @DeleteMapping("/me/deletion-request")
    public void withdrawDeletion(@AuthenticationPrincipal AuthUser me) {
        db.update("UPDATE users SET deletion_requested_at = NULL WHERE id = ?", me.id());
    }

    @GetMapping("/admin/messages")
    public Db.Page messages(@RequestParam(required = false) Boolean handled, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return db.page("*", "FROM support_messages", new Db.Where().and("handled = ?", handled), "id DESC", page, size);
    }

    @PatchMapping("/admin/messages/{id}/handled")
    public void handled(@PathVariable long id) {
        db.update("UPDATE support_messages SET handled = 1 WHERE id = ?", id);
    }

    @GetMapping("/admin/subscribers")
    public Db.Page subscribers(@RequestParam(required = false) String q, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return db.page("*", "FROM newsletter_subscribers", new Db.Where().like(q, "email"), "id DESC", page, size);
    }

    @DeleteMapping("/admin/subscribers/{id}")
    public void unsubscribe(@PathVariable long id) {
        if (db.update("DELETE FROM newsletter_subscribers WHERE id = ?", id) > 0) audit.log("SUBSCRIBER_REMOVED", "subscriber", id, null, null);
    }

    // ------------------------------------------------------------ astrologers

    public record Hours(@Min(1) @Max(7) int weekday, @NotNull LocalTime startTime, @NotNull LocalTime endTime) {
    }

    public record Astrologer(@NotBlank @Size(max = 120) String name, @Size(max = 5000) String bio, @Size(max = 120) String languages, @Size(max = 255) String specialities, @Min(0) @Max(80) Integer experienceYears,
                             @Size(max = 500) String photoUrl, @NotBlank String timezone, boolean active, @NotNull @Size(max = 50) List<@Valid Hours> hours) {
    }

    @GetMapping("/admin/astrologers")
    public List<Map<String, Object>> astrologers() {
        var rows = db.list("SELECT * FROM astrologers ORDER BY id");
        rows.forEach(r -> r.put("hours", db.list("SELECT weekday, start_time, end_time FROM astrologer_hours WHERE astrologer_id = ? ORDER BY weekday, start_time", r.get("id"))));
        return rows;
    }

    @PostMapping("/admin/astrologers")
    @Transactional
    public Map<String, Object> addAstrologer(@Valid @RequestBody Astrologer a) {
        long id = db.insert("INSERT INTO astrologers (name) VALUES (?)", a.name());
        writeAstrologer(id, a);
        audit.log("ASTROLOGER_CREATED", "astrologer", id, null, a);
        return Map.of("id", id);
    }

    @PutMapping("/admin/astrologers/{id}")
    @Transactional
    public void editAstrologer(@PathVariable long id, @Valid @RequestBody Astrologer a) {
        writeAstrologer(id, a);
        audit.log("ASTROLOGER_UPDATED", "astrologer", id, null, a);
    }

    private void writeAstrologer(long id, Astrologer a) {
        try {
            ZoneId.of(a.timezone());
        } catch (DateTimeException e) {
            throw ApiException.bad("The timezone is not valid");
        }
        if (a.hours().stream().anyMatch(h -> !h.endTime().isAfter(h.startTime()))) throw ApiException.bad("Every working period must end after it starts");
        if (db.count("SELECT COUNT(*) FROM astrologers WHERE id = ?", id) == 0) throw ApiException.notFound("This astrologer");
        db.update("UPDATE astrologers SET name=?, bio=?, languages=?, specialities=?, experience_years=?, photo_url=?, timezone=?, active=? WHERE id=?", a.name(), a.bio(), a.languages(), a.specialities(), a.experienceYears(), a.photoUrl(), a.timezone(), a.active(), id);
        db.update("DELETE FROM astrologer_hours WHERE astrologer_id = ?", id);
        for (Hours h : a.hours()) db.update("INSERT INTO astrologer_hours VALUES (?,?,?,?)", id, h.weekday(), h.startTime(), h.endTime());
    }

    // ------------------------------------------------------------ coupons

    public record Coupon(@NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{3,40}", message = "Use 3 to 40 letters, numbers, dashes") String code, @NotNull @Pattern(regexp = "PERCENT|FIXED") String kind, @NotNull @DecimalMin("0.01") BigDecimal amount,
                         @NotNull @DecimalMin("0") BigDecimal minPurchase, Long serviceId, @Min(1) Integer usageLimit, Instant expiresAt, boolean active) {
    }

    @GetMapping("/admin/coupons")
    public List<Map<String, Object>> coupons() {
        return db.list("SELECT c.*, s.title AS service_name FROM coupons c LEFT JOIN services s ON s.id = c.service_id ORDER BY c.id DESC");
    }

    @PostMapping("/admin/coupons")
    @Transactional
    public Map<String, Object> addCoupon(@Valid @RequestBody Coupon c) {
        checkCoupon(c);
        long id = db.insert("INSERT INTO coupons (code, kind, amount, min_purchase, service_id, usage_limit, expires_at, active) VALUES (UPPER(?),?,?,?,?,?,?,?)", c.code(), c.kind(), c.amount(), c.minPurchase(), c.serviceId(), c.usageLimit(), c.expiresAt(), c.active());
        audit.log("COUPON_CREATED", "coupon", id, null, c);
        return Map.of("id", id);
    }

    @PutMapping("/admin/coupons/{id}")
    @Transactional
    public void editCoupon(@PathVariable long id, @Valid @RequestBody Coupon c) {
        checkCoupon(c);
        db.update("UPDATE coupons SET code=UPPER(?), kind=?, amount=?, min_purchase=?, service_id=?, usage_limit=?, expires_at=?, active=? WHERE id=?", c.code(), c.kind(), c.amount(), c.minPurchase(), c.serviceId(), c.usageLimit(), c.expiresAt(), c.active(), id);
        audit.log("COUPON_UPDATED", "coupon", id, null, c);
    }

    @DeleteMapping("/admin/coupons/{id}")
    @Transactional
    public void deleteCoupon(@PathVariable long id) {
        db.update("DELETE FROM coupons WHERE id = ?", id);
        audit.log("COUPON_DELETED", "coupon", id, null, null);
    }

    private static void checkCoupon(Coupon c) {
        if ("PERCENT".equals(c.kind()) && c.amount().compareTo(BigDecimal.valueOf(100)) > 0) throw ApiException.bad("A percentage discount cannot be more than 100");
    }

    // ------------------------------------------------------------ pages and articles

    @GetMapping("/admin/content/{type}")
    public Db.Page contentList(@PathVariable String type, @RequestParam(required = false) String q, @RequestParam(required = false) String status, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return db.page("id, slug, title, category, status, publish_at, featured, version, updated_at", "FROM content_items", new Db.Where().and("type = ?", type(type)).like(q, "title", "slug").and("status = ?", status), "updated_at DESC", page, size);
    }

    @GetMapping("/admin/content/{type}/{id}")
    public Map<String, Object> contentOne(@PathVariable String type, @PathVariable long id) {
        var c = content.get(id);
        c.put("versions", content.versions(id));
        return c;
    }

    @PostMapping("/admin/content/{type}")
    public Map<String, Object> contentAdd(@PathVariable String type, @Valid @RequestBody ContentService.Input in) {
        return content.save(type(type), null, in);
    }

    @PutMapping("/admin/content/{type}/{id}")
    public Map<String, Object> contentEdit(@PathVariable String type, @PathVariable long id, @Valid @RequestBody ContentService.Input in) {
        return content.save(type(type), id, in);
    }

    @PostMapping("/admin/content/{type}/{id}/restore/{version}")
    public Map<String, Object> contentRestore(@PathVariable String type, @PathVariable long id, @PathVariable int version) {
        return content.restore(type(type), id, version);
    }

    @DeleteMapping("/admin/content/{type}/{id}")
    public void contentDelete(@PathVariable String type, @PathVariable long id) {
        content.delete(type(type), id);
    }

    private static String type(String t) {
        return switch (t) {
            case "pages" -> "PAGE";
            case "articles" -> "ARTICLE";
            default -> throw ApiException.notFound("This section");
        };
    }

    // ------------------------------------------------------------ settings, redirects, notifications

    @GetMapping("/admin/settings/{name}")
    public JsonNode setting(@PathVariable String name) {
        return settings.get(name);
    }

    @PutMapping("/admin/settings/{name}")
    public JsonNode saveSetting(@PathVariable String name, @RequestBody JsonNode value) {
        return settings.put(name, value);
    }

    public record Redirect(@NotBlank @Pattern(regexp = "/.*") @Size(max = 255) String fromPath, @NotBlank @Pattern(regexp = "(/(?!/)|https://).*", message = "Use a site path or an https address") @Size(max = 500) String toPath) {
    }

    @GetMapping("/admin/redirects")
    public List<Map<String, Object>> redirects() {
        return db.list("SELECT * FROM redirects ORDER BY id DESC");
    }

    @PostMapping("/admin/redirects")
    public void addRedirect(@Valid @RequestBody Redirect r) {
        if (r.fromPath().equals(r.toPath())) throw ApiException.bad("A path cannot redirect to itself");
        db.insert("INSERT INTO redirects (from_path, to_path) VALUES (?,?)", r.fromPath(), r.toPath());
        audit.log("REDIRECT_ADDED", "redirect", r.fromPath(), null, r);
    }

    @DeleteMapping("/admin/redirects/{id}")
    public void deleteRedirect(@PathVariable long id) {
        db.update("DELETE FROM redirects WHERE id = ?", id);
        audit.log("REDIRECT_DELETED", "redirect", id, null, null);
    }

    public record Template(@Size(max = 190) String subject, @NotBlank @Size(max = 5000) String body, boolean enabled) {
    }

    @GetMapping("/admin/notifications/templates")
    public List<Map<String, Object>> templates() {
        return db.list("SELECT * FROM notification_templates ORDER BY channel, code");
    }

    @PutMapping("/admin/notifications/templates/{channel}/{code}")
    public void editTemplate(@PathVariable String channel, @PathVariable String code, @Valid @RequestBody Template t) {
        if (db.count("SELECT COUNT(*) FROM notification_templates WHERE code = ? AND channel = ?", code, channel) == 0) throw ApiException.notFound("This template");
        db.update("UPDATE notification_templates SET subject = ?, body = ?, enabled = ? WHERE code = ? AND channel = ?", t.subject(), t.body(), t.enabled(), code, channel);
        audit.log("TEMPLATE_UPDATED", "template", channel + "/" + code, null, t);
    }

    @GetMapping("/admin/notifications")
    public Db.Page notifications(@RequestParam(required = false) String status, @RequestParam(required = false) String channel, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return db.page("id, code, channel, recipient, subject, status, attempts, error, booking_id, created_at, sent_at", "FROM notifications", new Db.Where().and("status = ?", status).and("channel = ?", channel), "id DESC", page, size);
    }

    @GetMapping("/admin/notifications/setup")
    public Map<String, Object> emailSetup() {
        return Map.of("via", mailer.via(), "from", mailer.from() == null ? "" : mailer.from());
    }

    public record TestEmail(@NotBlank @Email @Size(max = 190) String to) {
    }

    @PostMapping("/admin/notifications/test")
    public void testEmail(@Valid @RequestBody TestEmail t) {
        notifier.test(t.to());
    }

    @PostMapping("/admin/notifications/{id}/retry")
    public void retry(@PathVariable long id) {
        if (db.update("UPDATE notifications SET status = 'PENDING', attempts = 0, error = NULL WHERE id = ? AND status IN ('FAILED','SKIPPED') AND code <> 'PASSWORD_RESET'", id) == 0) throw ApiException.conflict("This message cannot be sent again");
    }

    // ------------------------------------------------------------ audit and exports

    @GetMapping("/admin/audit")
    public Db.Page auditLog(@RequestParam(required = false) String q, @RequestParam(required = false) String entity, @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "30") int size) {
        return db.page("id, actor, action, entity, entity_id, before_json, after_json, ip, user_agent, created_at", "FROM audit_logs", new Db.Where().like(q, "action", "actor", "entity_id").and("entity = ?", entity).and("created_at >= ?", from).and("created_at < ? + INTERVAL 1 DAY", to), "id DESC", page, size);
    }

    @GetMapping("/admin/audit/verify")
    public Map<String, Object> verifyAudit() {
        return audit.verify();
    }

    private static final Map<String, String> REPORTS = Map.of(
            "payments", "SELECT p.id, p.booking_id, b.full_name, b.email, b.service_name, p.provider, p.provider_payment_id, p.amount_minor/100 AS amount, p.refunded_minor/100 AS refunded, p.currency, p.status, p.created_at, p.paid_at FROM payments p JOIN bookings b ON b.id = p.booking_id WHERE p.created_at >= ? AND p.created_at < ? ORDER BY p.id",
            "refunds", "SELECT r.id, r.payment_id, r.provider_refund_id, r.amount_minor/100 AS amount, p.currency, r.status, r.reason, r.created_at, r.processed_at FROM refunds r JOIN payments p ON p.id = r.payment_id WHERE r.created_at >= ? AND r.created_at < ? ORDER BY r.id",
            "bookings", "SELECT id, full_name, email, phone, service_name, list_price, discount, price, coupon_code, payment_status, booking_status, starts_at, created_at FROM bookings WHERE created_at >= ? AND created_at < ? ORDER BY id",
            "customers", "SELECT id, full_name, email, phone, active, created_at FROM users WHERE role = 'CUSTOMER' AND created_at >= ? AND created_at < ? ORDER BY id",
            "subscribers", "SELECT id, email, language, created_at FROM newsletter_subscribers WHERE created_at >= ? AND created_at < ? ORDER BY id",
            "services", "SELECT service_name, COUNT(*) AS bookings, SUM(booking_status='COMPLETED') AS completed, SUM(booking_status='CANCELLED') AS cancelled, SUM(IF(payment_status IN ('PAID','PARTIALLY_REFUNDED'), price, 0)) AS paid_value FROM bookings WHERE created_at >= ? AND created_at < ? GROUP BY service_name ORDER BY bookings DESC",
            "monthly", "SELECT DATE_FORMAT(CONVERT_TZ(paid_at,'+00:00','+05:30'),'%Y-%m') AS month, currency, COUNT(*) AS payments, SUM(amount_minor)/100 AS gross, SUM(refunded_minor)/100 AS refunded, SUM(amount_minor - refunded_minor)/100 AS net FROM payments WHERE paid_at >= ? AND paid_at < ? GROUP BY month, currency ORDER BY month");

    @GetMapping("/admin/reports/{name}")
    public List<Map<String, Object>> report(@PathVariable String name, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        String sql = REPORTS.get(name);
        if (sql == null) throw ApiException.notFound("This report");
        audit.log("REPORT_EXPORTED", "report", name, null, Map.of("from", from, "to", to));
        return db.list(sql, from.atStartOfDay(INDIA).toInstant(), to.plusDays(1).atStartOfDay(INDIA).toInstant());
    }

    @GetMapping(value = "/admin/reports/{name}/csv")
    public ResponseEntity<String> csv(@PathVariable String name, @RequestParam LocalDate from, @RequestParam LocalDate to) {
        var rows = report(name, from, to);
        StringBuilder s = new StringBuilder("\uFEFF");
        if (!rows.isEmpty()) {
            s.append(String.join(",", rows.getFirst().keySet())).append("\r\n");
            for (var r : rows) s.append(String.join(",", r.values().stream().map(AdminController::cell).toList())).append("\r\n");
        }
        return ResponseEntity.ok().contentType(new MediaType("text", "csv", java.nio.charset.StandardCharsets.UTF_8)).header("Content-Disposition", "attachment; filename=\"" + name + "_" + from + "_" + to + ".csv\"").body(s.toString());
    }

    /** Text that a spreadsheet would run as a formula is prefixed, because customers type these values. */
    static String cell(Object v) {
        String t = v == null ? "" : v instanceof BigDecimal d ? d.toPlainString() : v.toString();
        if (!(v instanceof Number) && !t.isEmpty() && "=+-@\t\r".indexOf(t.charAt(0)) >= 0) t = "'" + t;
        return "\"" + t.replace("\"", "\"\"") + "\"";
    }
}
