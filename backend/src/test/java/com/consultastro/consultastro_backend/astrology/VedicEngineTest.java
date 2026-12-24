package com.consultastro.consultastro_backend.astrology;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.Set;

import static com.consultastro.consultastro_backend.astrology.VedicEngine.Ayanamsa.LAHIRI;
import static org.junit.jupiter.api.Assertions.*;

class VedicEngineTest {

    private static final Instant NOW = Instant.parse("2026-01-01T00:00:00Z");

    private static double gap(double a, double b) {
        return Math.abs(Ephemeris.norm(a - b + 180) - 180);
    }

    @Test
    void positionsAgreeWithSwissEphemerisAcross250Years() {
        double worstPlanet = 0, worstLagna = 0, worstAyanamsa = 0;
        for (String line : Ephemeris.read("/reference.csv")) {
            String[] c = line.split(",");
            Chart chart = VedicEngine.calculate(LocalDateTime.ofInstant(Instant.parse(c[0]), ZoneOffset.UTC), ZoneOffset.UTC,
                    Double.parseDouble(c[1]), Double.parseDouble(c[2]), LAHIRI, NOW);
            worstAyanamsa = Math.max(worstAyanamsa, gap(chart.ayanamsa(), Double.parseDouble(c[3])));
            worstLagna = Math.max(worstLagna, gap(chart.lagna().longitude(), Double.parseDouble(c[4])));
            for (int i = 0; i < 8; i++) {
                double d = gap(chart.planets().get(i).longitude(), Double.parseDouble(c[5 + i]));
                assertTrue(d < 0.02, chart.planets().get(i).name() + " off by " + d + " at " + c[0]);
                worstPlanet = Math.max(worstPlanet, d);
            }
        }
        System.out.printf("Worst error vs Swiss Ephemeris (degrees): planets %.5f, lagna %.5f, ayanamsa %.6f%n", worstPlanet, worstLagna, worstAyanamsa);
        assertTrue(worstLagna < 0.02, "lagna " + worstLagna);
        assertTrue(worstAyanamsa < 0.001, "ayanamsa " + worstAyanamsa);
    }

    @Test
    void usesHistoricalOffsetsForTheBirthplace() {
        Chart war = VedicEngine.calculate(LocalDateTime.parse("1943-06-01T12:00"), ZoneId.of("Asia/Kolkata"), 28.65, 77.23, LAHIRI, NOW);
        assertEquals("+06:30", war.utcOffset());
        Chart gapTime = VedicEngine.calculate(LocalDateTime.parse("2024-03-10T02:30"), ZoneId.of("America/New_York"), 40.7, -74, LAHIRI, NOW);
        assertTrue(gapTime.notes().getFirst().contains("skipped"));
    }

    @Test
    void dashasCover120YearsWithoutGaps() {
        Instant birth = Instant.parse("1990-08-15T04:00:00Z");
        var d = VedicEngine.dashas(100, birth); // 100 deg = Pushya, ruled by Saturn, half elapsed
        assertEquals("Saturn", d.getFirst().lord());
        assertTrue(!d.getFirst().start().isAfter(birth) && d.getFirst().end().isAfter(birth));
        assertEquals(120 * 365.25, Duration.between(d.getFirst().start(), d.getLast().end()).toHours() / 24.0, 0.1);
        for (var m : d) {
            assertEquals(9, m.sub().size());
            for (int i = 1; i < 9; i++) assertTrue(Math.abs(Duration.between(m.sub().get(i - 1).end(), m.sub().get(i).start()).toSeconds()) <= 1);
            assertTrue(Math.abs(Duration.between(m.sub().getLast().end(), m.end()).toSeconds()) <= 1);
        }
        assertEquals(3, VedicEngine.current(d, NOW).size());
    }

    @Test
    void divisionalChartsFollowParashara() {
        assertEquals(0, VedicEngine.varga(9, 1));       // Aries 1st navamsa = Aries
        assertEquals(9, VedicEngine.varga(9, 31));      // Taurus starts at Capricorn
        assertEquals(11, VedicEngine.varga(9, 359.9));  // Pisces last navamsa = Pisces (vargottama)
        assertEquals(9, VedicEngine.varga(10, 31));     // Taurus D10 starts from the 9th = Capricorn
        assertEquals(7, VedicEngine.varga(7, 31));      // Taurus D7 starts from the 7th = Scorpio
        assertEquals(4, VedicEngine.varga(2, 5));       // odd sign, first hora = Leo
        assertEquals(3, VedicEngine.varga(2, 35));      // even sign, first hora = Cancer
        assertEquals(1, VedicEngine.varga(30, 32));     // even sign, first trimsamsa = Taurus
        for (int n : VedicEngine.VARGAS) {
            Set<Integer> seen = new HashSet<>();
            for (double lon = 0.01; lon < 360; lon += 0.13) seen.add(VedicEngine.varga(n, lon));
            assertEquals(n == 2 ? 2 : n == 30 ? 10 : 12, seen.size(), "D" + n);
        }
    }

    @Test
    void ashtakootaIsBoundedAndDetectsSameNadi() {
        for (int[] row : Ashtakoota.YONI_POINTS) assertEquals(14, row.length);
        for (int i = 0; i < 14; i++) for (int j = 0; j < 14; j++) assertEquals(Ashtakoota.YONI_POINTS[i][j], Ashtakoota.YONI_POINTS[j][i], i + "," + j);
        for (double g = 1; g < 360; g += 7) for (double b = 1; b < 360; b += 7) for (var k : Ashtakoota.score(g, b)) assertTrue(k.points() >= 0 && k.points() <= k.max());
        assertEquals(28, Ashtakoota.score(5, 5).stream().mapToDouble(Ashtakoota.Koota::points).sum()); // identical Moons lose only Nadi
    }
}
