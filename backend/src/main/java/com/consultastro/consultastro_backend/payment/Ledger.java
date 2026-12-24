package com.consultastro.consultastro_backend.payment;

import com.consultastro.consultastro_backend.booking.BookingService;
import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.Audit;
import com.consultastro.consultastro_backend.common.Db;
import com.consultastro.consultastro_backend.notification.Notifier;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Set;

/** The only code that changes money state. Every method is idempotent and locks the payment row first. */
@Service
@RequiredArgsConstructor
public class Ledger {

    private final Db db;
    private final Audit audit;
    private final BookingService bookings;
    private final Notifier notifier;

    @Transactional
    public void created(long bookingId, String provider, String orderId, long minor, String currency) {
        long id = db.insert("INSERT INTO payments (booking_id, provider, provider_order_id, amount_minor, currency) VALUES (?,?,?,?,?)", bookingId, provider, orderId, minor, currency);
        audit.log("PAYMENT_CREATED", "payment", id, null, Map.of("bookingId", bookingId, "provider", provider, "amountMinor", minor, "currency", currency));
    }

    @Transactional
    public void paid(String provider, String orderId, String paymentId, long minor, String currency) {
        var p = db.one("SELECT * FROM payments WHERE provider = ? AND provider_order_id = ? FOR UPDATE", provider, orderId).orElseThrow(() -> ApiException.notFound("This payment"));
        if (!Set.of("CREATED", "PENDING", "FAILED").contains((String) p.get("status"))) return;
        if (Db.id(p.get("amountMinor")) != minor || !currency.equalsIgnoreCase((String) p.get("currency"))) {
            audit.log("PAYMENT_AMOUNT_MISMATCH", "payment", p.get("id"), Map.of("expected", p.get("amountMinor")), Map.of("received", minor, "currency", currency));
            throw ApiException.conflict("The paid amount does not match this booking");
        }
        db.update("UPDATE payments SET status = 'SUCCESS', provider_payment_id = ?, paid_at = UTC_TIMESTAMP(3) WHERE id = ?", paymentId, p.get("id"));
        String booking = bookings.confirmPaid(Db.id(p.get("bookingId")));
        audit.log("PAYMENT_SUCCESS", "payment", p.get("id"), Map.of("status", p.get("status")), Map.of("status", "SUCCESS", "providerPaymentId", paymentId));
        notifier.booking("NEEDS_RESCHEDULE".equals(booking) ? "BOOKING_NEEDS_TIME" : "PAYMENT_CONFIRMED", Db.id(p.get("bookingId")), Map.of("amount", money(minor, currency)));
    }

    @Transactional
    public void failed(String provider, String orderId) {
        db.update("UPDATE payments SET status = 'FAILED' WHERE provider = ? AND provider_order_id = ? AND status IN ('CREATED','PENDING')", provider, orderId);
    }

    /** Records the intent before calling the provider, so a crash in between is visible and never refunds twice. */
    @Transactional
    public Map<String, Object> refundRequested(long paymentId, Long minor, String reason) {
        var p = db.one("SELECT * FROM payments WHERE id = ? FOR UPDATE", paymentId).orElseThrow(() -> ApiException.notFound("This payment"));
        if (!Set.of("SUCCESS", "PARTIALLY_REFUNDED").contains((String) p.get("status"))) throw ApiException.conflict("REFUND_PENDING".equals(p.get("status")) ? "A refund for this payment is already in progress" : "This payment cannot be refunded");
        long left = Db.id(p.get("amountMinor")) - Db.id(p.get("refundedMinor")), amount = minor == null ? left : minor;
        if (amount <= 0 || amount > left) throw ApiException.bad("The refund must be between 0 and the amount not yet refunded");
        long id = db.insert("INSERT INTO refunds (payment_id, amount_minor, status, reason) VALUES (?,?,'PENDING',?)", paymentId, amount, reason);
        db.update("UPDATE payments SET status = 'REFUND_PENDING' WHERE id = ?", paymentId);
        audit.log("REFUND_REQUESTED", "refund", id, null, Map.of("paymentId", paymentId, "amountMinor", amount, "reason", reason));
        return Map.of("refundId", id, "amount", amount, "provider", p.get("provider"), "providerPaymentId", p.get("providerPaymentId"));
    }

    @Transactional
    public void refundUpdate(Long refundId, String providerRefundId, String outcome) {
        var found = db.one("SELECT payment_id FROM refunds WHERE id = ? OR provider_refund_id = ? LIMIT 1", refundId == null ? -1 : refundId, providerRefundId);
        if (found.isEmpty()) {
            audit.log("REFUND_UNKNOWN", "refund", providerRefundId, null, Map.of("outcome", outcome)); // e.g. issued from the provider's own dashboard
            return;
        }
        Object paymentId = found.get().get("paymentId");
        var p = db.one("SELECT * FROM payments WHERE id = ? FOR UPDATE", paymentId).orElseThrow();
        var r = db.one("SELECT * FROM refunds WHERE id = ? OR provider_refund_id = ? LIMIT 1", refundId == null ? -1 : refundId, providerRefundId).orElseThrow();
        if (!"PENDING".equals(r.get("status"))) return;
        db.update("UPDATE refunds SET provider_refund_id = COALESCE(?, provider_refund_id), status = ?, processed_at = IF(? = 'PENDING', NULL, UTC_TIMESTAMP(3)) WHERE id = ?", providerRefundId, outcome, outcome, r.get("id"));
        if ("PENDING".equals(outcome)) return;
        long done = db.count("SELECT COALESCE(SUM(amount_minor), 0) FROM refunds WHERE payment_id = ? AND status = 'PROCESSED'", paymentId), total = Db.id(p.get("amountMinor"));
        String status = done == 0 ? "SUCCESS" : done >= total ? "REFUNDED" : "PARTIALLY_REFUNDED";
        db.update("UPDATE payments SET refunded_minor = ?, status = ? WHERE id = ?", done, status, paymentId);
        if (done > 0) db.update("UPDATE bookings SET payment_status = ? WHERE id = ?", status, p.get("bookingId"));
        audit.log("REFUND_" + outcome, "refund", r.get("id"), null, Map.of("paymentId", paymentId, "refundedMinor", done, "status", status));
        if ("PROCESSED".equals(outcome)) notifier.booking("REFUND_PROCESSED", Db.id(p.get("bookingId")), Map.of("amount", money(Db.id(r.get("amountMinor")), (String) p.get("currency"))));
    }

    /** Returns false when this webhook event was already handled. */
    public boolean firstTime(String provider, String eventId, String type) {
        try {
            db.update("INSERT INTO payment_events (provider, event_id, type) VALUES (?,?,?)", provider, eventId, type);
            return true;
        } catch (DuplicateKeyException e) {
            return false;
        }
    }

    static String money(long minor, String currency) {
        return ("INR".equalsIgnoreCase(currency) ? "₹" : "$") + BigDecimal.valueOf(minor, 2).toPlainString();
    }
}
