package com.consultastro.consultastro_backend.booking;

import com.consultastro.consultastro_backend.auth.AuthUser;
import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.Db;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class BookingController {

    private static final String LIST = "b.id, b.full_name, b.email, b.phone, b.service_name, b.price, b.price_usd, b.discount, b.coupon_code, b.payment_status, b.booking_status, b.starts_at, b.ends_at, b.created_at, b.astrologer_id, a.name AS astrologer_name";
    private static final String FROM = "FROM bookings b LEFT JOIN astrologers a ON a.id = b.astrologer_id";

    private final BookingService bookings;
    private final Slots slots;
    private final Coupons coupons;
    private final Db db;

    public record Move(Long astrologerId, @NotNull Instant startsAt, String bookingToken) {
    }

    public record Status(@NotNull String bookingStatus) {
    }

    public record Notes(@Size(max = 5000) String notes) {
    }

    @PostMapping("/bookings")
    Map<String, Object> create(@Valid @RequestBody BookingService.BookingRequest r, @AuthenticationPrincipal AuthUser me) {
        return bookings.create(r, me, false);
    }

    @GetMapping("/public/slots")
    List<Instant> slots(@RequestParam long serviceId, @RequestParam long astrologerId, @RequestParam LocalDate date) {
        int minutes = (int) db.count("SELECT COALESCE(MAX(duration), 0) FROM services WHERE id = ? AND active = 1", serviceId);
        if (minutes == 0) throw ApiException.notFound("This service");
        return slots.free(astrologerId, minutes, date);
    }

    @GetMapping("/public/coupon")
    Map<String, Object> coupon(@RequestParam String code, @RequestParam long serviceId) {
        BigDecimal price = (BigDecimal) db.one("SELECT ROUND(price * (100 - discount_percent) / 100, 2) AS p FROM services WHERE id = ? AND active = 1", serviceId).orElseThrow(() -> ApiException.notFound("This service")).get("p");
        BigDecimal off = coupons.discount(code, serviceId, price);
        return Map.of("discount", off, "price", price.subtract(off));
    }

    @GetMapping("/me/bookings")
    List<Map<String, Object>> mine(@AuthenticationPrincipal AuthUser me) {
        return db.list("SELECT " + LIST + " " + FROM + " WHERE b.user_id = ? ORDER BY b.id DESC LIMIT 200", me.id());
    }

    @PostMapping("/me/bookings/{id}/cancel")
    void cancel(@PathVariable long id, @AuthenticationPrincipal AuthUser me) {
        bookings.cancelByCustomer(id, null, me);
    }

    @PostMapping("/me/bookings/{id}/reschedule")
    void move(@PathVariable long id, @Valid @RequestBody Move m, @AuthenticationPrincipal AuthUser me) {
        bookings.reschedule(id, m.bookingToken(), me, m.astrologerId(), m.startsAt(), false);
    }

    // ---- owner

    @GetMapping("/admin/bookings")
    Db.Page all(@RequestParam(required = false) String q, @RequestParam(required = false) String status, @RequestParam(required = false) String payment, @RequestParam(required = false) Long serviceId,
                @RequestParam(required = false) Long astrologerId, @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to,
                @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        var where = new Db.Where().like(q, "b.full_name", "b.email", "b.phone", "b.id").and("b.booking_status = ?", status).and("b.payment_status = ?", payment).and("b.service_id = ?", serviceId)
                .and("b.astrologer_id = ?", astrologerId).and("b.created_at >= ?", from).and("b.created_at < ? + INTERVAL 1 DAY", to);
        return db.page(LIST, FROM, where, "b.id DESC", page, size);
    }

    @GetMapping("/admin/bookings/{id}")
    Map<String, Object> one(@PathVariable long id) {
        var b = db.one("SELECT " + LIST + ", b.date_of_birth, b.birth_time, b.birth_place, b.qualification, b.question, b.internal_notes, b.list_price, b.user_id, b.service_id " + FROM + " WHERE b.id = ?", id)
                .orElseThrow(() -> ApiException.notFound("This booking"));
        b.put("payments", db.list("SELECT id, provider, provider_order_id, provider_payment_id, amount_minor, refunded_minor, currency, status, created_at, paid_at FROM payments WHERE booking_id = ? ORDER BY id DESC", id));
        return b;
    }

    @PostMapping("/admin/bookings")
    Map<String, Object> manual(@Valid @RequestBody BookingService.BookingRequest r, @AuthenticationPrincipal AuthUser me) {
        return bookings.create(r, me, true);
    }

    @PatchMapping("/admin/bookings/{id}/status")
    void status(@PathVariable long id, @Valid @RequestBody Status s) {
        bookings.setStatus(id, s.bookingStatus());
    }

    @PostMapping("/admin/bookings/{id}/reschedule")
    void adminMove(@PathVariable long id, @Valid @RequestBody Move m, @AuthenticationPrincipal AuthUser me) {
        bookings.reschedule(id, null, me, m.astrologerId(), m.startsAt(), true);
    }

    @PutMapping("/admin/bookings/{id}/notes")
    void notes(@PathVariable long id, @Valid @RequestBody Notes n) {
        bookings.setNotes(id, n.notes());
    }
}
