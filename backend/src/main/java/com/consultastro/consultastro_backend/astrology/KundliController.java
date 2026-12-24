package com.consultastro.consultastro_backend.astrology;

import com.consultastro.consultastro_backend.auth.AuthUser;
import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.Db;
import com.consultastro.consultastro_backend.content.Settings;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.*;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class KundliController {

    private final Places places;
    private final Settings settings;
    private final Db db;

    public record Birth(@NotNull LocalDate date, @NotNull LocalTime time, @NotNull @DecimalMin("-66") @DecimalMax("66") Double latitude, @NotNull @DecimalMin("-180") @DecimalMax("180") Double longitude,
                        @NotBlank String timezone, String ayanamsa) {
        Chart chart(String fallback) {
            return VedicEngine.calculate(LocalDateTime.of(date, time), zone(timezone), latitude, longitude, VedicEngine.Ayanamsa.valueOf(ayanamsa == null || ayanamsa.isBlank() ? fallback : ayanamsa), Instant.now());
        }
    }

    public record Pair(@NotNull @Valid Birth groom, @NotNull @Valid Birth bride) {
    }

    public record Profile(@NotBlank @Size(max = 120) String label, @Pattern(regexp = "|male|female|other") String gender, @NotNull LocalDate birthDate, @NotNull LocalTime birthTime, @NotBlank @Size(max = 190) String place,
                          @NotNull @DecimalMin("-66") @DecimalMax("66") Double latitude, @NotNull @DecimalMin("-180") @DecimalMax("180") Double longitude, @NotBlank String timezone) {
    }

    @GetMapping("/public/places")
    List<Places.Place> places(@RequestParam @Size(max = 80) String q) {
        return places.search(q);
    }

    @PostMapping("/kundli/calculate")
    Chart calculate(@Valid @RequestBody Birth b) {
        return b.chart(ayanamsa());
    }

    @PostMapping("/kundli/match")
    Ashtakoota.Result match(@Valid @RequestBody Pair p) {
        return Ashtakoota.match(p.groom().chart(ayanamsa()), p.bride().chart(ayanamsa()));
    }

    /** Gochar for a date, with houses counted from the given sign (0 = Aries). */
    @GetMapping("/kundli/transits")
    List<Chart.Planet> transits(@RequestParam(required = false) LocalDate date, @RequestParam(defaultValue = "0") @Min(0) @Max(11) int from) {
        Instant at = date == null ? Instant.now() : date.atTime(6, 30).toInstant(ZoneOffset.UTC);
        return VedicEngine.transits(at, VedicEngine.Ayanamsa.valueOf(ayanamsa()), from);
    }

    @GetMapping("/me/birth-profiles")
    List<Map<String, Object>> profiles(@AuthenticationPrincipal AuthUser me) {
        return db.list("SELECT id, label, gender, birth_date, birth_time, place, latitude, longitude, timezone FROM birth_profiles WHERE user_id = ? ORDER BY id", me.id());
    }

    @PostMapping("/me/birth-profiles")
    Map<String, Object> add(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody Profile p) {
        if (db.count("SELECT COUNT(*) FROM birth_profiles WHERE user_id = ?", me.id()) >= 25) throw ApiException.conflict("You can keep up to 25 birth profiles");
        zone(p.timezone());
        return Map.of("id", db.insert("INSERT INTO birth_profiles (user_id, label, gender, birth_date, birth_time, place, latitude, longitude, timezone) VALUES (?,?,?,?,?,?,?,?,?)",
                me.id(), p.label(), p.gender(), p.birthDate(), p.birthTime(), p.place(), p.latitude(), p.longitude(), p.timezone()));
    }

    @DeleteMapping("/me/birth-profiles/{id}")
    void remove(@AuthenticationPrincipal AuthUser me, @PathVariable long id) {
        if (db.update("DELETE FROM birth_profiles WHERE id = ? AND user_id = ?", id, me.id()) == 0) throw ApiException.notFound("This birth profile");
    }

    private String ayanamsa() {
        return settings.get("astrology").path("defaultAyanamsa").asString("LAHIRI");
    }

    static ZoneId zone(String id) {
        try {
            return ZoneId.of(id);
        } catch (DateTimeException e) {
            throw ApiException.bad("The timezone is not valid");
        }
    }
}
