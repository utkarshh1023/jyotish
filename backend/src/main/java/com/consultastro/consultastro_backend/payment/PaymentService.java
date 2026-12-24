package com.consultastro.consultastro_backend.payment;

import com.consultastro.consultastro_backend.auth.AuthUser;
import com.consultastro.consultastro_backend.booking.BookingService;
import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.AppProperties;
import com.consultastro.consultastro_backend.common.Crypto;
import com.consultastro.consultastro_backend.common.Db;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentService {

    private final AppProperties app;
    private final Gateways gateways;
    private final Ledger ledger;
    private final BookingService bookings;
    private final Db db;
    private final JsonMapper json;
    private final TransactionTemplate tx;

    public Map<String, Object> start(long bookingId, String token, AuthUser me, String provider) {
        var b = bookings.authorised(bookingId, token, me);
        // A customer who paid but lost the confirmation must not be charged again, so earlier attempts are checked first.
        if ("PENDING".equals(b.get("paymentStatus"))) {
            for (var p : db.list("SELECT id FROM payments WHERE booking_id = ? AND status IN ('CREATED','PENDING') ORDER BY id DESC LIMIT 5", bookingId)) reconcile(Db.id(p.get("id")));
            b = bookings.authorised(bookingId, token, me);
        }
        if (!"PENDING".equals(b.get("paymentStatus"))) throw ApiException.conflict("This booking is already paid");
        if (!"PENDING".equals(b.get("bookingStatus"))) throw ApiException.conflict("This booking is no longer open. Please book again.");
        Map<String, Object> out = new LinkedHashMap<>();
        try {
            if ("STRIPE".equals(provider)) {
                if (!app.stripe().ready()) throw ApiException.notConfigured("International card payment");
                if (b.get("priceUsd") == null) throw ApiException.bad("This service cannot be paid in US dollars yet");
                long minor = minor((BigDecimal) b.get("priceUsd"));
                JsonNode s = gateways.stripeCheckout(bookingId, (String) b.get("serviceName"), minor, (String) b.get("email"), app.siteUrl() + "/payment-result");
                ledger.created(bookingId, "STRIPE", s.path("id").asString(), minor, "USD");
                out.put("url", s.path("url").asString());
            } else {
                if (!app.razorpay().ready()) throw ApiException.notConfigured("Razorpay payment");
                long minor = minor((BigDecimal) b.get("price"));
                String order = gateways.razorpayOrder(bookingId, minor);
                ledger.created(bookingId, "RAZORPAY", order, minor, "INR");
                out.putAll(Map.of("orderId", order, "amount", minor, "currency", "INR", "keyId", app.razorpay().keyId(), "name", b.get("fullName"), "email", b.get("email"), "phone", b.get("phone")));
            }
        } catch (RestClientException e) {
            throw gatewayDown(e);
        }
        return out;
    }

    /** For the owner's payments page: are the keys there, which kind are they, and does Razorpay accept them? */
    public Map<String, Object> razorpaySetup() {
        String state = "OFF";
        if (app.razorpay().ready()) {
            state = app.razorpay().keyId().startsWith("rzp_live_") ? "LIVE" : "TEST";
            try {
                gateways.razorpayPing();
            } catch (HttpClientErrorException.Unauthorized e) {
                state = "REJECTED";
            } catch (RestClientException e) {
                state = "UNREACHABLE";
            }
        }
        String hook = app.razorpay().webhookSecret();
        return Map.of("state", state, "webhook", hook != null && !hook.isBlank());
    }

    /** Razorpay's browser callback. The signature proves Razorpay issued it; the stored order ties it to this booking and amount. */
    public void verifyRazorpay(String orderId, String paymentId, String signature) {
        if (!app.razorpay().ready()) throw ApiException.notConfigured("Razorpay payment");
        if (!Crypto.same(Crypto.hmacSha256(app.razorpay().keySecret(), orderId + "|" + paymentId), signature)) throw ApiException.bad("The payment signature is not valid");
        var p = db.one("SELECT amount_minor, currency FROM payments WHERE provider = 'RAZORPAY' AND provider_order_id = ?", orderId).orElseThrow(() -> ApiException.notFound("This payment"));
        ledger.paid("RAZORPAY", orderId, paymentId, Db.id(p.get("amountMinor")), (String) p.get("currency"));
    }

    public Map<String, Object> status(long bookingId, String token, AuthUser me) {
        var b = bookings.authorised(bookingId, token, me);
        if ("PENDING".equals(b.get("paymentStatus"))) {
            db.one("SELECT id FROM payments WHERE booking_id = ? AND status IN ('CREATED','PENDING') ORDER BY id DESC LIMIT 1", bookingId).ifPresent(p -> {
                try {
                    reconcile(Db.id(p.get("id")));
                } catch (ApiException e) {
                    log.info("Could not check payment {} yet: {}", p.get("id"), e.getMessage());
                }
            });
            b = bookings.authorised(bookingId, token, me);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        for (String k : new String[]{"id", "serviceName", "price", "paymentStatus", "bookingStatus", "startsAt"}) out.put(k, b.get(k));
        return out;
    }

    public void razorpayWebhook(String body, String signature, String eventId) {
        String secret = app.razorpay().webhookSecret();
        if (secret == null || secret.isBlank()) throw ApiException.notConfigured("The Razorpay webhook");
        if (!Crypto.same(Crypto.hmacSha256(secret, body), signature)) throw new ApiException(HttpStatus.BAD_REQUEST, "BAD_SIGNATURE", "Invalid signature");
        JsonNode e = json.readTree(body);
        String type = e.path("event").asString("");
        handleOnce("RAZORPAY", eventId == null || eventId.isBlank() ? Crypto.sha256(body) : eventId, type, () -> {
            JsonNode pay = e.at("/payload/payment/entity"), refund = e.at("/payload/refund/entity");
            switch (type) {
                case "payment.captured", "order.paid" -> known("RAZORPAY", pay.path("order_id").asString(""), () ->
                        ledger.paid("RAZORPAY", pay.path("order_id").asString(), pay.path("id").asString(), pay.path("amount").asLong(), pay.path("currency").asString()));
                case "refund.processed" -> ledger.refundUpdate(ref(refund.at("/notes/refund_id")), refund.path("id").asString(), "PROCESSED");
                case "refund.failed" -> ledger.refundUpdate(ref(refund.at("/notes/refund_id")), refund.path("id").asString(), "FAILED");
                default -> { // payment.failed is not final: Razorpay lets the customer retry on the same order
                }
            }
        });
    }

    public void stripeWebhook(String body, String header) {
        String secret = app.stripe().webhookSecret();
        if (secret == null || secret.isBlank()) throw ApiException.notConfigured("The Stripe webhook");
        verifyStripe(secret, body, header, Instant.now().getEpochSecond());
        JsonNode e = json.readTree(body), o = e.at("/data/object");
        String type = e.path("type").asString("");
        handleOnce("STRIPE", e.path("id").asString(), type, () -> {
            switch (type) {
                case "checkout.session.completed", "checkout.session.async_payment_succeeded" -> known("STRIPE", o.path("id").asString(""), () -> settleStripe(o));
                case "checkout.session.expired", "checkout.session.async_payment_failed" -> ledger.failed("STRIPE", o.path("id").asString());
                case "refund.updated", "refund.failed" -> ledger.refundUpdate(ref(o.at("/metadata/refund_id")), o.path("id").asString(), refundOutcome(o.path("status").asString("")));
                default -> {
                }
            }
        });
    }

    static void verifyStripe(String secret, String body, String header, long now) {
        String t = null;
        boolean ok = false;
        for (String part : (header == null ? "" : header).split(",")) if (part.startsWith("t=")) t = part.substring(2);
        if (t != null && t.matches("\\d{1,12}") && Math.abs(now - Long.parseLong(t)) <= 300) {
            String expect = Crypto.hmacSha256(secret, t + "." + body);
            for (String part : header.split(",")) if (part.startsWith("v1=") && Crypto.same(expect, part.substring(3))) ok = true;
        }
        if (!ok) throw new ApiException(HttpStatus.BAD_REQUEST, "BAD_SIGNATURE", "Invalid signature");
    }

    /** The event marker and its effect commit together: if handling fails, the provider's retry is processed again. */
    private void handleOnce(String provider, String eventId, String type, Runnable work) {
        tx.executeWithoutResult(s -> {
            if (ledger.firstTime(provider, eventId, type)) work.run();
        });
    }

    /** Orders created outside this site (for example a payment link) are acknowledged and ignored. */
    private void known(String provider, String orderId, Runnable work) {
        if (db.count("SELECT COUNT(*) FROM payments WHERE provider = ? AND provider_order_id = ?", provider, orderId) > 0) work.run();
    }

    private void settleStripe(JsonNode s) {
        if ("paid".equals(s.path("payment_status").asString(""))) ledger.paid("STRIPE", s.path("id").asString(), s.path("payment_intent").asString(), s.path("amount_total").asLong(), s.path("currency").asString());
    }

    /** Asks the provider for the truth and applies it. This is the only way an owner can "fix" a payment. */
    public void reconcile(long paymentId) {
        var p = db.one("SELECT * FROM payments WHERE id = ?", paymentId).orElseThrow(() -> ApiException.notFound("This payment"));
        String order = (String) p.get("providerOrderId");
        try {
            if ("STRIPE".equals(p.get("provider"))) {
                if (!app.stripe().ready()) throw ApiException.notConfigured("Stripe");
                settleStripe(gateways.stripeSession(order));
            } else {
                if (!app.razorpay().ready()) throw ApiException.notConfigured("Razorpay");
                for (JsonNode pay : gateways.razorpayOrderPayments(order)) if ("captured".equals(pay.path("status").asString(""))) ledger.paid("RAZORPAY", order, pay.path("id").asString(), pay.path("amount").asLong(), pay.path("currency").asString());
            }
        } catch (RestClientException e) {
            throw gatewayDown(e);
        }
    }

    public void refund(long paymentId, Long minor, String reason) {
        var r = ledger.refundRequested(paymentId, minor, reason);
        long id = Db.id(r.get("refundId")), amount = Db.id(r.get("amount"));
        String pay = (String) r.get("providerPaymentId");
        try {
            JsonNode res = "STRIPE".equals(r.get("provider")) ? gateways.stripeRefund(pay, amount, id) : gateways.razorpayRefund(pay, amount, id);
            ledger.refundUpdate(id, res.path("id").asString(), refundOutcome(res.path("status").asString("")));
        } catch (HttpClientErrorException e) { // the provider clearly said no, so nothing moved
            log.warn("Refund {} refused: {}", id, e.getStatusCode());
            ledger.refundUpdate(id, null, "FAILED");
            throw new ApiException(HttpStatus.BAD_GATEWAY, "REFUND_REFUSED", "The payment provider refused this refund. No money was moved.");
        } catch (RestClientException e) { // unknown outcome: stay pending until the webhook reports it
            log.error("Refund {} has no confirmed outcome", id, e);
            throw new ApiException(HttpStatus.BAD_GATEWAY, "REFUND_UNCONFIRMED", "The provider did not answer. The refund stays pending until it confirms; do not refund again.");
        }
    }

    private static String refundOutcome(String s) {
        return switch (s) {
            case "processed", "succeeded" -> "PROCESSED";
            case "failed", "canceled" -> "FAILED";
            default -> "PENDING";
        };
    }

    private static Long ref(JsonNode n) {
        String s = n.asString("");
        return s.matches("\\d{1,18}") ? Long.valueOf(s) : null;
    }

    private static long minor(BigDecimal amount) {
        return amount.movePointRight(2).longValueExact();
    }

    private static ApiException gatewayDown(RestClientException e) {
        if (e instanceof HttpClientErrorException.Unauthorized) {
            log.error("The payment provider rejected the API keys. Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (or the Stripe key) and restart.");
            return new ApiException(HttpStatus.BAD_GATEWAY, "GATEWAY_KEYS", "Payment is not set up correctly on this site. You have not been charged; please contact us.");
        }
        log.error("Payment provider call failed: {}", e.getMessage());
        return new ApiException(HttpStatus.BAD_GATEWAY, "GATEWAY", "The payment provider is not responding. You have not been charged; please try again.");
    }
}
