package com.consultastro.consultastro_backend.payment;

import com.consultastro.consultastro_backend.auth.AuthUser;
import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.AppProperties;
import com.consultastro.consultastro_backend.common.Db;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentService payments;
    private final AppProperties app;
    private final Db db;

    public record Start(@NotNull Long bookingId, String bookingToken, @Pattern(regexp = "RAZORPAY|STRIPE") String provider) {
    }

    public record Verify(@NotBlank String razorpayOrderId, @NotBlank String razorpayPaymentId, @NotBlank String razorpaySignature) {
    }

    public record StatusOf(@NotNull Long bookingId, String bookingToken) {
    }

    public record Refund(@Positive Long amountMinor, @NotBlank @Size(max = 255) String reason) {
    }

    @GetMapping("/payment/methods")
    Map<String, Boolean> methods() {
        return Map.of("razorpay", app.razorpay().ready(), "stripe", app.stripe().ready());
    }

    @PostMapping("/payment/create-order")
    Map<String, Object> start(@Valid @RequestBody Start r, @AuthenticationPrincipal AuthUser me) {
        return payments.start(r.bookingId(), r.bookingToken(), me, r.provider() == null ? "RAZORPAY" : r.provider());
    }

    @PostMapping("/payment/verify")
    void verify(@Valid @RequestBody Verify r) {
        payments.verifyRazorpay(r.razorpayOrderId(), r.razorpayPaymentId(), r.razorpaySignature());
    }

    @PostMapping("/payment/status")
    Map<String, Object> status(@Valid @RequestBody StatusOf r, @AuthenticationPrincipal AuthUser me) {
        return payments.status(r.bookingId(), r.bookingToken(), me);
    }

    @PostMapping("/payment/webhook/razorpay")
    void razorpay(@RequestBody String body, @RequestHeader(name = "X-Razorpay-Signature", required = false) String signature, @RequestHeader(name = "x-razorpay-event-id", required = false) String id) {
        payments.razorpayWebhook(body, signature, id);
    }

    @PostMapping("/payment/webhook/stripe")
    void stripe(@RequestBody String body, @RequestHeader(name = "Stripe-Signature", required = false) String signature) {
        payments.stripeWebhook(body, signature);
    }

    @GetMapping("/me/payments")
    List<Map<String, Object>> mine(@AuthenticationPrincipal AuthUser me) {
        return db.list("SELECT p.id, p.booking_id, p.provider, p.provider_payment_id, p.amount_minor, p.refunded_minor, p.currency, p.status, p.paid_at, b.service_name, b.full_name, b.email FROM payments p JOIN bookings b ON b.id = p.booking_id WHERE b.user_id = ? AND p.paid_at IS NOT NULL ORDER BY p.id DESC", me.id());
    }

    // ---- owner: read, reconcile, refund. There is no endpoint that sets a payment status.

    @GetMapping("/admin/payments")
    Db.Page all(@RequestParam(required = false) String q, @RequestParam(required = false) String status, @RequestParam(required = false) String provider,
                @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        var where = new Db.Where().like(q, "b.full_name", "b.email", "p.provider_order_id", "p.provider_payment_id").and("p.status = ?", status).and("p.provider = ?", provider)
                .and("p.created_at >= ?", from).and("p.created_at < ? + INTERVAL 1 DAY", to);
        return db.page("p.id, p.booking_id, p.provider, p.provider_order_id, p.provider_payment_id, p.amount_minor, p.refunded_minor, p.currency, p.status, p.created_at, p.paid_at, b.full_name, b.email, b.service_name",
                "FROM payments p JOIN bookings b ON b.id = p.booking_id", where, "p.id DESC", page, size);
    }

    @GetMapping("/admin/payments/setup")
    Map<String, Object> setup() {
        return payments.razorpaySetup();
    }

    @GetMapping("/admin/payments/{id}")
    Map<String, Object> one(@PathVariable long id) {
        var p = db.one("SELECT p.*, b.full_name, b.email, b.phone, b.service_name, b.booking_status FROM payments p JOIN bookings b ON b.id = p.booking_id WHERE p.id = ?", id).orElseThrow(() -> ApiException.notFound("This payment"));
        p.put("refunds", db.list("SELECT id, provider_refund_id, amount_minor, status, reason, created_at, processed_at FROM refunds WHERE payment_id = ? ORDER BY id DESC", id));
        return p;
    }

    @PostMapping("/admin/payments/{id}/refund")
    void refund(@PathVariable long id, @Valid @RequestBody Refund r) {
        payments.refund(id, r.amountMinor(), r.reason());
    }

    @PostMapping("/admin/payments/{id}/reconcile")
    void reconcile(@PathVariable long id) {
        payments.reconcile(id);
    }
}
