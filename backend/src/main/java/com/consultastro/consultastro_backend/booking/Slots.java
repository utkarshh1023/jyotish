package com.consultastro.consultastro_backend.booking;

import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.Db;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Component;

import java.time.*;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Availability in 15-minute cells. Reserving inserts one row per cell, so two people can never hold the same minute. */
@Component
@RequiredArgsConstructor
public class Slots {

    private static final int CELL = 15, STEP = 30;
    private static final Duration LEAD = Duration.ofHours(2);
    private final Db db;

    public List<Instant> free(long astrologerId, int minutes, LocalDate date) {
        Map<String, Object> a = astrologer(astrologerId);
        ZoneId zone = ZoneId.of((String) a.get("timezone"));
        if (date.isAfter(LocalDate.now(zone).plusDays(90))) return List.of();
        Set<Instant> taken = new HashSet<>();
        Instant from = date.atStartOfDay(zone).toInstant();
        db.list("SELECT c.cell_start FROM booking_cells c JOIN bookings b ON b.id = c.booking_id WHERE c.astrologer_id = ? AND c.cell_start BETWEEN ? AND ? AND NOT (b.booking_status = 'PENDING' AND b.hold_until < UTC_TIMESTAMP(3))",
                astrologerId, from.minus(Duration.ofDays(1)), from.plus(Duration.ofDays(2))).forEach(r -> taken.add(Db.instant(r.get("cellStart"))));
        List<Instant> out = new ArrayList<>();
        for (var h : hours(astrologerId, date)) {
            LocalDateTime end = date.atTime((LocalTime) h.get("endTime"));
            for (LocalDateTime t = date.atTime((LocalTime) h.get("startTime")); !t.plusMinutes(minutes).isAfter(end); t = t.plusMinutes(STEP)) {
                Instant start = t.atZone(zone).toInstant();
                if (start.isAfter(Instant.now().plus(LEAD)) && cells(start, minutes).stream().noneMatch(taken::contains)) out.add(start);
            }
        }
        return out;
    }

    /**
     * Queues bookings for one astrologer. Call it before writing the booking: the insert takes a shared lock on the
     * astrologer row through its foreign key, and two inserts upgrading that lock would deadlock.
     */
    public void queue(long astrologerId) {
        db.one("SELECT id FROM astrologers WHERE id = ? AND active = 1 FOR UPDATE", astrologerId).orElseThrow(() -> ApiException.notFound("This astrologer"));
    }

    /** Must run inside the booking transaction, after {@link #queue}. */
    public void reserve(long bookingId, long astrologerId, Instant start, int minutes, boolean insideHours) {
        ZoneId zone = ZoneId.of((String) astrologer(astrologerId).get("timezone"));
        ZonedDateTime local = start.atZone(zone);
        if (local.getMinute() % CELL != 0 || local.getSecond() != 0 || local.getNano() != 0) throw ApiException.bad("Please choose one of the offered times");
        if (insideHours) {
            LocalTime s = local.toLocalTime(), e = local.plusMinutes(minutes).toLocalTime();
            boolean open = hours(astrologerId, local.toLocalDate()).stream().anyMatch(h -> !s.isBefore((LocalTime) h.get("startTime")) && !e.isAfter((LocalTime) h.get("endTime")) && e.isAfter(s));
            if (!open || start.isBefore(Instant.now().plus(LEAD))) throw ApiException.conflict("That time is no longer available. Please choose another.");
        }
        List<Instant> cells = cells(start, minutes);
        db.update("DELETE c FROM booking_cells c JOIN bookings b ON b.id = c.booking_id WHERE c.astrologer_id = ? AND c.cell_start BETWEEN ? AND ? AND b.booking_status = 'PENDING' AND b.hold_until < UTC_TIMESTAMP(3)",
                astrologerId, cells.getFirst(), cells.getLast());
        try {
            for (Instant c : cells) db.update("INSERT INTO booking_cells (astrologer_id, cell_start, booking_id) VALUES (?,?,?)", astrologerId, c, bookingId);
        } catch (DuplicateKeyException e) {
            throw ApiException.conflict("Someone just took that time. Please choose another.");
        }
    }

    public void release(long bookingId) {
        db.update("DELETE FROM booking_cells WHERE booking_id = ?", bookingId);
    }

    private Map<String, Object> astrologer(long id) {
        return db.one("SELECT timezone FROM astrologers WHERE id = ? AND active = 1", id).orElseThrow(() -> ApiException.notFound("This astrologer"));
    }

    private List<Map<String, Object>> hours(long id, LocalDate date) {
        return db.list("SELECT start_time, end_time FROM astrologer_hours WHERE astrologer_id = ? AND weekday = ? ORDER BY start_time", id, date.getDayOfWeek().getValue());
    }

    private static List<Instant> cells(Instant start, int minutes) {
        List<Instant> out = new ArrayList<>();
        for (int m = 0; m < minutes; m += CELL) out.add(start.plus(Duration.ofMinutes(m)));
        return out;
    }
}
