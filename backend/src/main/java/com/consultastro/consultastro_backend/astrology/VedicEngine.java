package com.consultastro.consultastro_backend.astrology;

import com.consultastro.consultastro_backend.astrology.Ephemeris.Body;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static com.consultastro.consultastro_backend.astrology.Ephemeris.norm;

/** Deterministic Parashari calculations: same input, same output, no I/O and no AI. See docs/ASTROLOGY.md. */
public final class VedicEngine {

    /** Bump whenever a formula changes, so stored reports can always say what produced them. */
    public static final String VERSION = "consultastro-1.0.0";

    /** Ayanamsa at J2000.0 in degrees. General precession carries it to other dates. */
    public enum Ayanamsa {
        LAHIRI(23.857092), RAMAN(22.410791), KRISHNAMURTI(23.760240);
        final double j2000;

        Ayanamsa(double j2000) {
            this.j2000 = j2000;
        }

        double at(double t) {
            return j2000 + ((((-0.000023857 * t + 0.00007964) * t + 1.1054348) * t + 5028.796195) * t) / 3600;
        }
    }

    static final List<String> PLANETS = List.of("Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu");
    /** Lords of Aries..Pisces. */
    static final List<String> SIGN_LORDS = List.of("Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter");
    private static final List<String> DASHA = List.of("Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury");
    private static final int[] DASHA_YEARS = {7, 20, 6, 10, 7, 18, 16, 19, 17};
    private static final double YEAR_SECONDS = 365.25 * 86400;
    private static final double STAR = 360.0 / 27;
    private static final Map<String, Integer> EXALTED = Map.of("Sun", 0, "Moon", 1, "Mars", 9, "Mercury", 5, "Jupiter", 3, "Venus", 11, "Saturn", 6);
    static final int[] VARGAS = {1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60};

    private VedicEngine() {
    }

    public static Chart calculate(LocalDateTime local, ZoneId zone, double lat, double lon, Ayanamsa ayanamsa, Instant now) {
        if (local.getYear() < 1800 || local.getYear() > 2149) throw new IllegalArgumentException("Birth year must be between 1800 and 2149");
        if (Math.abs(lat) > 66 || Math.abs(lon) > 180) throw new IllegalArgumentException("Latitude must be within 66 degrees of the equator");
        List<String> notes = new ArrayList<>();
        var offsets = zone.getRules().getValidOffsets(local);
        if (offsets.isEmpty()) notes.add("This clock time was skipped by a daylight-saving change; the next valid time was used.");
        if (offsets.size() > 1) notes.add("This clock time happened twice because of a daylight-saving change; the first one was used.");
        ZonedDateTime birth = local.atZone(zone);

        Ephemeris eph = Ephemeris.at(birth.toInstant());
        double ayan = ayanamsa.at(eph.centuries());
        double shift = ayan + eph.nutationDegrees();
        Chart.Point lagna = point(norm(eph.ascendant(lat, lon) - shift));
        if (lagna.degree() < 0.5 || lagna.degree() > 29.5) notes.add("The Lagna is within half a degree of a sign boundary, so a birth time error of about two minutes could change it.");

        List<Chart.Planet> planets = positions(eph, ayanamsa, lagna.sign());
        Map<String, Chart.Planet> by = new LinkedHashMap<>();
        planets.forEach(p -> by.put(p.name(), p));

        List<Chart.House> houses = new ArrayList<>();
        for (int h = 1; h <= 12; h++) {
            int sign = (lagna.sign() + h - 1) % 12, number = h;
            String lord = SIGN_LORDS.get(sign);
            houses.add(new Chart.House(h, sign, lord, by.get(lord).house(),
                    planets.stream().filter(p -> p.house() == number).map(Chart.Planet::name).toList()));
        }

        List<Chart.Aspect> aspects = new ArrayList<>();
        for (Chart.Planet p : planets) {
            // Rahu and Ketu aspects are disputed between traditions, so they are left out.
            for (int k : switch (p.name()) {
                case "Mars" -> new int[]{4, 7, 8};
                case "Jupiter" -> new int[]{5, 7, 9};
                case "Saturn" -> new int[]{3, 7, 10};
                case "Rahu", "Ketu" -> new int[0];
                default -> new int[]{7};
            }) {
                int to = (p.house() + k - 2) % 12 + 1;
                aspects.add(new Chart.Aspect(p.name(), p.house(), to, houses.get(to - 1).occupants()));
            }
        }

        Map<String, Chart.Varga> vargas = new LinkedHashMap<>();
        for (int d : VARGAS) {
            Map<String, Integer> signs = new LinkedHashMap<>();
            planets.forEach(p -> signs.put(p.name(), varga(d, p.longitude())));
            vargas.put("D" + d, new Chart.Varga(varga(d, lagna.longitude()), signs));
        }

        Chart.Planet moon = by.get("Moon"), mars = by.get("Mars");
        List<Chart.Period> dashas = dashas(moon.longitude(), birth.toInstant());
        Set<Integer> manglik = Set.of(1, 4, 7, 8, 12);
        int marsFromMoon = (mars.sign() - moon.sign() + 12) % 12 + 1;
        return new Chart(VERSION, ayanamsa.name(), ayan, birth.toInstant(), birth.getOffset().getId(), zone.getId(), lat, lon, notes,
                lagna, planets, houses, aspects, vargas, dashas, current(dashas, now),
                new Chart.Manglik(manglik.contains(mars.house()), manglik.contains(marsFromMoon)));
    }

    /** Gochar: where the grahas are at a moment, counted in houses from the given sign. */
    public static List<Chart.Planet> transits(Instant when, Ayanamsa ayanamsa, int fromSign) {
        return positions(Ephemeris.at(when), ayanamsa, fromSign);
    }

    private static List<Chart.Planet> positions(Ephemeris eph, Ayanamsa ayanamsa, int firstSign) {
        double shift = ayanamsa.at(eph.centuries()) + eph.nutationDegrees();
        Ephemeris before = eph.plusDays(-0.05), after = eph.plusDays(0.05);
        double sun = eph.longitude(Body.SUN);
        List<Chart.Planet> out = new ArrayList<>();
        for (String name : PLANETS) {
            boolean node = name.equals("Rahu") || name.equals("Ketu");
            double tropical, speed;
            if (node) {
                tropical = eph.meanNode() + (name.equals("Ketu") ? 180 : 0);
                speed = arc(before.meanNode(), after.meanNode()) / 0.1;
            } else {
                Body b = Body.valueOf(name.toUpperCase());
                tropical = eph.longitude(b);
                speed = arc(before.longitude(b), after.longitude(b)) / 0.1;
            }
            Chart.Point p = point(norm(tropical - shift));
            boolean retro = speed < 0;
            double orb = switch (name) {
                case "Moon" -> 12;
                case "Mars" -> 17;
                case "Mercury" -> retro ? 12 : 14;
                case "Jupiter" -> 11;
                case "Venus" -> retro ? 8 : 10;
                case "Saturn" -> 15;
                default -> -1;
            };
            out.add(new Chart.Planet(name, p.longitude(), p.sign(), p.degree(), p.nakshatra(), p.pada(), DASHA.get(p.nakshatra() % 9),
                    (p.sign() - firstSign + 12) % 12 + 1, SIGN_LORDS.get(p.sign()), speed, retro,
                    Math.abs(arc(sun, tropical)) <= orb, dignity(name, p.sign())));
        }
        return out;
    }

    private static String dignity(String planet, int sign) {
        Integer ex = EXALTED.get(planet);
        if (ex == null) return "";
        if (ex == sign) return "EXALTED";
        if ((ex + 6) % 12 == sign) return "DEBILITATED";
        return SIGN_LORDS.get(sign).equals(planet) ? "OWN" : "";
    }

    static Chart.Point point(double lon) {
        int star = Math.min(26, (int) (lon / STAR));
        return new Chart.Point(lon, (int) (lon / 30) % 12, lon % 30, star, Math.min(4, (int) ((lon - star * STAR) / (STAR / 4)) + 1));
    }

    /** Sign (0 = Aries) of a longitude in divisional chart D-n, following Brihat Parashara Hora Shastra. */
    static int varga(int n, double lon) {
        int s = (int) (lon / 30) % 12;
        double d = lon % 30;
        int part = Math.min(n - 1, (int) (d * n / 30));
        boolean odd = s % 2 == 0;
        return switch (n) {
            case 1 -> s;
            case 2 -> odd == (part == 0) ? 4 : 3;
            case 3 -> (s + 4 * part) % 12;
            case 4 -> (s + 3 * part) % 12;
            case 7 -> (s + (odd ? 0 : 6) + part) % 12;
            case 9, 27 -> (new int[]{0, 9, 6, 3}[n == 9 ? s % 4 : (4 - s % 4) % 4] + part) % 12;
            case 10 -> (s + (odd ? 0 : 8) + part) % 12;
            case 12, 60 -> (s + part) % 12;
            case 16, 45 -> (new int[]{0, 4, 8}[s % 3] + part) % 12;
            case 20 -> (new int[]{0, 8, 4}[s % 3] + part) % 12;
            case 24 -> ((odd ? 4 : 3) + part) % 12;
            case 30 -> odd ? (d < 5 ? 0 : d < 10 ? 10 : d < 18 ? 8 : d < 25 ? 2 : 6)
                    : (d < 5 ? 1 : d < 12 ? 5 : d < 20 ? 11 : d < 25 ? 9 : 7);
            case 40 -> ((odd ? 0 : 6) + part) % 12;
            default -> throw new IllegalArgumentException("Unsupported division D" + n);
        };
    }

    /** Vimshottari maha > antar > pratyantar, 120 years, 365.25-day year. */
    static List<Chart.Period> dashas(double moonLon, Instant birth) {
        int star = Math.min(26, (int) (moonLon / STAR));
        int first = star % 9;
        double elapsed = (moonLon - star * STAR) / STAR;
        Instant start = birth.minusMillis(Math.round(elapsed * DASHA_YEARS[first] * YEAR_SECONDS * 1000));
        List<Chart.Period> out = new ArrayList<>();
        for (int i = 0; i < 9; i++) {
            int lord = (first + i) % 9;
            Chart.Period p = period(lord, start, DASHA_YEARS[lord] * YEAR_SECONDS, 3);
            out.add(p);
            start = p.end();
        }
        return out;
    }

    private static Chart.Period period(int lord, Instant start, double seconds, int depth) {
        List<Chart.Period> sub = new ArrayList<>();
        double offset = 0;
        for (int i = 0; depth > 1 && i < 9; i++) {
            int l = (lord + i) % 9;
            double len = seconds * DASHA_YEARS[l] / 120;
            sub.add(period(l, start.plusMillis(Math.round(offset * 1000)), len, depth - 1));
            offset += len;
        }
        return new Chart.Period(DASHA.get(lord), start.truncatedTo(ChronoUnit.SECONDS),
                start.plusMillis(Math.round(seconds * 1000)).truncatedTo(ChronoUnit.SECONDS), sub);
    }

    static List<Chart.Period> current(List<Chart.Period> periods, Instant now) {
        List<Chart.Period> out = new ArrayList<>();
        List<Chart.Period> level = periods;
        while (!level.isEmpty()) {
            var hit = level.stream().filter(p -> !now.isBefore(p.start()) && now.isBefore(p.end())).findFirst();
            if (hit.isEmpty()) break;
            out.add(new Chart.Period(hit.get().lord(), hit.get().start(), hit.get().end(), List.of()));
            level = hit.get().sub();
        }
        return out;
    }

    /** Signed shortest arc from a to b, degrees. */
    private static double arc(double a, double b) {
        return norm(b - a + 180) - 180;
    }
}
