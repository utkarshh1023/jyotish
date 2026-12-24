package com.consultastro.consultastro_backend.booking;

import com.consultastro.consultastro_backend.auth.AuthUser;
import com.consultastro.consultastro_backend.auth.User;
import com.consultastro.consultastro_backend.catalog.ConsultationService;
import com.consultastro.consultastro_backend.catalog.ConsultationServiceRepository;
import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.Audit;
import com.consultastro.consultastro_backend.common.Crypto;
import com.consultastro.consultastro_backend.common.Db;
import com.consultastro.consultastro_backend.notification.Notifier;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Slf4j
@Service
@RequiredArgsConstructor
public class BookingService {

    /** What an owner may move a booking to by hand. Payment state is never settable here. */
    private static final Map<String, Set<String>> MOVES = Map.of(
            "PENDING", Set.of("CANCELLED"),
            "CONFIRMED", Set.of("IN_PROGRESS", "COMPLETED", "CANCELLED"),
            "IN_PROGRESS", Set.of("COMPLETED", "CANCELLED"),
            "NEEDS_RESCHEDULE", Set.of("CANCELLED"));

    private final ConsultationServiceRepository services;
    private final Slots slots;
    private final Coupons coupons;
    private final Db db;
    private final Audit audit;
    private final Notifier notifier;

    public record BookingRequest(@NotNull Long serviceId, @NotBlank @Size(max = 120) String fullName, @NotBlank @Email @Size(max = 190) String email,
                                 @NotBlank @Pattern(regexp = "\\+?[0-9 ()-]{7,20}", message = "Enter a valid phone number") String phone,
                                 @NotNull @Past LocalDate dateOfBirth, @NotNull LocalTime birthTime, @NotBlank @Size(max = 190) String birthPlace,
                                 @Size(max = 190) String qualification, @NotBlank @Size(max = 4000) String question,
                                 Long astrologerId, Instant startsAt, @Size(max = 40) String couponCode) {
    }

    @Transactional
    public Map<String, Object> create(BookingRequest r, AuthUser me, boolean byOwner) {
        ConsultationService s = services.findByIdAndDeletedAtIsNull(r.serviceId()).filter(x -> Boolean.TRUE.equals(x.getActive())).orElseThrow(() -> ApiException.notFound("This service"));
        boolean live = "LIVE".equals(s.getDeliveryType());
        boolean slotted = r.astrologerId() != null && r.startsAt() != null;
        if (live && !slotted && !byOwner && db.count("SELECT COUNT(*) FROM astrologers a WHERE a.active = 1 AND EXISTS (SELECT 1 FROM astrologer_hours h WHERE h.astrologer_id = a.id)") > 0)
            throw ApiException.bad("Please choose an astrologer and a time");

        if (slotted) slots.queue(r.astrologerId());

        BigDecimal list = s.getPrice().setScale(2, RoundingMode.HALF_UP), price = s.discounted(list);
        String coupon = r.couponCode() == null || r.couponCode().isBlank() ? null : r.couponCode().trim().toUpperCase(Locale.ROOT);
        if (coupon != null) {
            price = price.subtract(coupons.discount(coupon, s.getId(), price));
            coupons.use(coupon);
        }
        // Dollars follow the same proportion, so one coupon gives the same percentage in both currencies.
        BigDecimal usd = s.getPriceUsd() == null ? null : list.signum() == 0 ? BigDecimal.ZERO : s.getPriceUsd().multiply(price).divide(list, 2, RoundingMode.HALF_UP);
        boolean free = price.signum() == 0;
        String token = Crypto.token();
        Instant now = Instant.now(), hold = now.plus(slotted ? Duration.ofMinutes(20) : Duration.ofHours(24));
        long id = db.insert("""
                        INSERT INTO bookings (full_name, email, phone, date_of_birth, birth_time, birth_place, qualification, question, service_id, payment_status, booking_status, created_at,
                          user_id, astrologer_id, service_name, list_price, discount, price, price_usd, coupon_code, starts_at, ends_at, hold_until, access_hash)
                        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                r.fullName().trim(), r.email().trim().toLowerCase(Locale.ROOT), r.phone(), r.dateOfBirth(), r.birthTime(), r.birthPlace(), r.qualification(), r.question(), s.getId(),
                free ? "NOT_REQUIRED" : "PENDING", free ? "CONFIRMED" : "PENDING", now, me == null || byOwner ? null : me.id(), slotted ? r.astrologerId() : null, s.getTitle(), list, list.subtract(price), price, usd, coupon,
                slotted ? r.startsAt() : null, slotted ? r.startsAt().plus(Duration.ofMinutes(s.getDuration())) : null, hold, Crypto.sha256(token));
        if (slotted) slots.reserve(id, r.astrologerId(), r.startsAt(), s.getDuration(), !byOwner);
        notifier.booking(free ? "BOOKING_CONFIRMED" : "BOOKING_CREATED", id, Map.of());
        if (byOwner) audit.log("BOOKING_CREATED", "booking", id, null, Map.of("service", s.getTitle(), "price", price));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("bookingId", id);
        out.put("bookingToken", token);
        out.put("serviceName", s.getTitle());
        out.put("servicePrice", price);
        out.put("priceUsd", usd);
        out.put("paymentRequired", !free);
        out.put("holdUntil", hold);
        return out;
    }

    /** The booking, if the caller owns it, holds its token, or is the site owner. Everyone else gets "not found". */
    public Map<String, Object> authorised(long id, String token, AuthUser me) {
        var b = db.one("SELECT * FROM bookings WHERE id = ?", id).orElseThrow(() -> ApiException.notFound("This booking"));
        boolean ok = me != null && (User.SUPER_ADMIN.equals(me.role()) || b.get("userId") != null && Db.id(b.get("userId")) == me.id())
                || token != null && Crypto.same(Crypto.sha256(token), (String) b.get("accessHash"));
        if (!ok) throw ApiException.notFound("This booking");
        return b;
    }

    /** Called only after a payment provider has confirmed the money. Caller holds the payment row lock. Returns the new status. */
    public String confirmPaid(long id) {
        var b = lock(id);
        String status = (String) b.get("bookingStatus");
        // Paid after the hold ran out or after cancelling: the slot is gone, so the owner must arrange a new time or refund.
        String next = switch (status) {
            case "PENDING" -> "CONFIRMED";
            case "EXPIRED" -> b.get("startsAt") == null ? "CONFIRMED" : "NEEDS_RESCHEDULE";
            case "CANCELLED" -> "NEEDS_RESCHEDULE";
            default -> status;
        };
        db.update("UPDATE bookings SET payment_status = 'PAID', booking_status = ?, hold_until = NULL, version = version + 1 WHERE id = ?", next, id);
        return next;
    }

    @Transactional
    public void setStatus(long id, String to) {
        var b = lock(id);
        String from = (String) b.get("bookingStatus");
        if (from.equals(to)) return;
        if (!MOVES.getOrDefault(from, Set.of()).contains(to)) throw ApiException.conflict("A booking cannot go from " + from + " to " + to);
        if ("CANCELLED".equals(to)) {
            cancel(b);
            return;
        }
        db.update("UPDATE bookings SET booking_status = ?, version = version + 1 WHERE id = ?", to, id);
        audit.log("BOOKING_STATUS", "booking", id, Map.of("status", from), Map.of("status", to));
        if ("COMPLETED".equals(to) && db.count("SELECT COUNT(*) FROM services WHERE id = ? AND delivery_type = 'REPORT'", b.get("serviceId")) > 0) notifier.booking("REPORT_READY", id, Map.of());
    }

    @Transactional
    public void cancelByCustomer(long id, String token, AuthUser me) {
        authorised(id, token, me);
        var b = lock(id);
        if (!Set.of("PENDING", "CONFIRMED", "NEEDS_RESCHEDULE").contains((String) b.get("bookingStatus"))) throw ApiException.conflict("This booking can no longer be cancelled");
        if (b.get("startsAt") != null && Db.instant(b.get("startsAt")).isBefore(Instant.now().plus(Duration.ofHours(12)))) throw ApiException.conflict("Bookings can be cancelled online up to 12 hours before. Please contact us.");
        cancel(b);
    }

    private void cancel(Map<String, Object> b) {
        long id = Db.id(b.get("id"));
        slots.release(id);
        if ("PENDING".equals(b.get("paymentStatus"))) coupons.giveBack((String) b.get("couponCode"));
        db.update("UPDATE bookings SET booking_status = 'CANCELLED', version = version + 1 WHERE id = ?", id);
        audit.log("BOOKING_CANCELLED", "booking", id, Map.of("status", b.get("bookingStatus")), Map.of("status", "CANCELLED", "payment", b.get("paymentStatus")));
        notifier.booking("BOOKING_CANCELLED", id, Map.of());
    }

    @Transactional
    public void reschedule(long id, String token, AuthUser me, Long astrologerId, Instant startsAt, boolean byOwner) {
        authorised(id, token, me);
        var b = lock(id);
        if (!Set.of("PENDING", "CONFIRMED", "NEEDS_RESCHEDULE").contains((String) b.get("bookingStatus"))) throw ApiException.conflict("This booking can no longer be moved");
        if (!byOwner && b.get("startsAt") != null && !"NEEDS_RESCHEDULE".equals(b.get("bookingStatus")) && Db.instant(b.get("startsAt")).isBefore(Instant.now().plus(Duration.ofHours(12)))) throw ApiException.conflict("Bookings can be moved online up to 12 hours before. Please contact us.");
        Long who = astrologerId != null ? astrologerId : b.get("astrologerId") == null ? null : Db.id(b.get("astrologerId"));
        if (who == null) throw ApiException.bad("Please choose an astrologer");
        int minutes = (int) db.count("SELECT duration FROM services WHERE id = ?", b.get("serviceId"));
        slots.queue(who);
        slots.release(id);
        slots.reserve(id, who, startsAt, minutes, !byOwner);
        String status = "NEEDS_RESCHEDULE".equals(b.get("bookingStatus")) ? "CONFIRMED" : (String) b.get("bookingStatus");
        db.update("UPDATE bookings SET astrologer_id = ?, starts_at = ?, ends_at = ?, booking_status = ?, reminder_sent = 0, version = version + 1 WHERE id = ?", who, startsAt, startsAt.plus(Duration.ofMinutes(minutes)), status, id);
        audit.log("BOOKING_RESCHEDULED", "booking", id, Map.of("startsAt", String.valueOf(b.get("startsAt"))), Map.of("startsAt", startsAt.toString(), "astrologerId", who));
        notifier.booking("BOOKING_RESCHEDULED", id, Map.of());
    }

    @Transactional
    public void setNotes(long id, String notes) {
        lock(id);
        db.update("UPDATE bookings SET internal_notes = ? WHERE id = ?", notes, id);
        audit.log("BOOKING_NOTES", "booking", id, null, null);
    }

    private Map<String, Object> lock(long id) {
        return db.one("SELECT * FROM bookings WHERE id = ? FOR UPDATE", id).orElseThrow(() -> ApiException.notFound("This booking"));
    }

    /** Lets go of unpaid holds. */
    @Scheduled(fixedDelay = 60_000, initialDelay = 30_000)
    @Transactional
    public void expireHolds() {
        for (var b : db.list("SELECT id, coupon_code FROM bookings WHERE booking_status = 'PENDING' AND payment_status = 'PENDING' AND hold_until < UTC_TIMESTAMP(3) LIMIT 100 FOR UPDATE SKIP LOCKED")) {
            slots.release(Db.id(b.get("id")));
            coupons.giveBack((String) b.get("couponCode"));
            db.update("UPDATE bookings SET booking_status = 'EXPIRED', version = version + 1 WHERE id = ?", b.get("id"));
        }
    }

    @Scheduled(fixedDelay = 300_000, initialDelay = 60_000)
    @Transactional
    public void remind() {
        for (var b : db.list("SELECT id FROM bookings WHERE booking_status = 'CONFIRMED' AND reminder_sent = 0 AND starts_at BETWEEN UTC_TIMESTAMP(3) AND UTC_TIMESTAMP(3) + INTERVAL 24 HOUR LIMIT 100 FOR UPDATE SKIP LOCKED")) {
            db.update("UPDATE bookings SET reminder_sent = 1 WHERE id = ?", b.get("id"));
            notifier.booking("APPOINTMENT_REMINDER", Db.id(b.get("id")), Map.of());
        }
    }
}
