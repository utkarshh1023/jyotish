package com.consultastro.consultastro_backend.payment;

import com.consultastro.consultastro_backend.common.AppProperties;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Map;

/** Server-to-server calls to Razorpay and Stripe over their documented REST APIs. */
@Slf4j
@Component
public class Gateways {

    private final AppProperties app;
    private final RestClient razorpay;
    private final RestClient stripe;

    public Gateways(AppProperties app) {
        this.app = app;
        var http = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
        http.setReadTimeout(Duration.ofSeconds(20));
        razorpay = RestClient.builder().requestFactory(http).baseUrl(app.razorpay().baseUrl()).defaultHeaders(h -> h.setBasicAuth(app.razorpay().keyId(), app.razorpay().keySecret())).build();
        stripe = RestClient.builder().requestFactory(http).baseUrl(app.stripe().baseUrl()).defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + app.stripe().secretKey()).build();
    }

    /** Money is captured without anyone pressing a button, whatever the Razorpay dashboard is set to. Uncaptured payments go back to the customer. */
    private static final Map<String, Object> CAPTURE = Map.of("capture", "automatic", "capture_options", Map.of("automatic_expiry_period", 1440, "manual_expiry_period", 7200, "refund_speed", "optimum"));

    /** Reads one order, only to learn whether Razorpay accepts the keys. */
    void razorpayPing() {
        razorpay.get().uri("/v1/orders?count=1").retrieve().toBodilessEntity();
    }

    String razorpayOrder(long bookingId, long minor) {
        return razorpay.post().uri("/v1/orders").contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("amount", minor, "currency", "INR", "receipt", "booking_" + bookingId, "payment", CAPTURE, "notes", Map.of("booking_id", Long.toString(bookingId)))).retrieve().body(JsonNode.class).path("id").asString();
    }

    JsonNode razorpayOrderPayments(String orderId) {
        return razorpay.get().uri("/v1/orders/{id}/payments", orderId).retrieve().body(JsonNode.class).path("items");
    }

    JsonNode razorpayRefund(String paymentId, long minor, long refundId) {
        return razorpay.post().uri("/v1/payments/{id}/refund", paymentId).contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("amount", minor, "receipt", "refund_" + refundId, "notes", Map.of("refund_id", Long.toString(refundId)))).retrieve().body(JsonNode.class);
    }

    JsonNode stripeCheckout(long bookingId, String service, long minor, String email, String returnUrl) {
        var f = new LinkedMultiValueMap<String, String>();
        f.add("mode", "payment");
        f.add("client_reference_id", Long.toString(bookingId));
        f.add("customer_email", email);
        f.add("success_url", returnUrl + "?provider=stripe");
        f.add("cancel_url", returnUrl + "?provider=stripe&cancelled=1");
        f.add("line_items[0][quantity]", "1");
        f.add("line_items[0][price_data][currency]", "usd");
        f.add("line_items[0][price_data][unit_amount]", Long.toString(minor));
        f.add("line_items[0][price_data][product_data][name]", service);
        return stripe.post().uri("/v1/checkout/sessions").contentType(MediaType.APPLICATION_FORM_URLENCODED).body(f).retrieve().body(JsonNode.class);
    }

    JsonNode stripeSession(String id) {
        return stripe.get().uri("/v1/checkout/sessions/{id}", id).retrieve().body(JsonNode.class);
    }

    JsonNode stripeRefund(String paymentIntent, long minor, long refundId) {
        var f = new LinkedMultiValueMap<String, String>();
        f.add("payment_intent", paymentIntent);
        f.add("amount", Long.toString(minor));
        f.add("metadata[refund_id]", Long.toString(refundId));
        return stripe.post().uri("/v1/refunds").header("Idempotency-Key", "refund-" + refundId).contentType(MediaType.APPLICATION_FORM_URLENCODED).body(f).retrieve().body(JsonNode.class);
    }
}
