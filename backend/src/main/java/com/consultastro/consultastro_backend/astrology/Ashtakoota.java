package com.consultastro.consultastro_backend.astrology;

import java.util.List;
import java.util.Map;
import java.util.Set;

/** 36-point guna milan from the two Moon positions. Regional texts differ slightly on Vashya and Yoni points. */
public final class Ashtakoota {

    public record Koota(String name, double points, double max) {
    }

    public record Result(double total, double max, List<Koota> kootas, boolean groomManglik, boolean brideManglik) {
    }

    private static final int[] VARNA = {3, 2, 1, 4, 3, 2, 1, 4, 3, 2, 1, 4};
    private static final double[][] VASHYA = { // chatushpada, manava, jalachara, vanachara, keeta (rows: groom)
            {2, 1, 1, 0.5, 1}, {1, 2, 0.5, 0, 1}, {1, 0.5, 2, 1, 1}, {0, 0, 0, 2, 0}, {1, 1, 1, 0, 2}};
    /** horse elephant sheep serpent dog cat rat cow buffalo tiger deer monkey mongoose lion */
    private static final int[] YONI = {0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1};
    static final int[][] YONI_POINTS = {
            {4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 3, 3, 2, 1}, {2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0},
            {2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1}, {3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2},
            {2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1}, {2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1},
            {2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2}, {1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1},
            {0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1}, {1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1},
            {3, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1}, {3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2},
            {2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2}, {1, 0, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 2, 4}};
    /** 0 deva, 1 manushya, 2 rakshasa */
    private static final int[] GANA = {0, 1, 2, 1, 0, 1, 0, 0, 2, 2, 1, 1, 0, 2, 0, 2, 0, 2, 2, 1, 1, 0, 2, 2, 1, 1, 0};
    private static final int[][] GANA_POINTS = {{6, 6, 0}, {5, 6, 0}, {1, 0, 6}};
    private static final int[] NADI = {0, 1, 2, 2, 1, 0};
    private static final Map<String, Set<String>> FRIENDS = Map.of(
            "Sun", Set.of("Moon", "Mars", "Jupiter"), "Moon", Set.of("Sun", "Mercury"), "Mars", Set.of("Sun", "Moon", "Jupiter"),
            "Mercury", Set.of("Sun", "Venus"), "Jupiter", Set.of("Sun", "Moon", "Mars"), "Venus", Set.of("Mercury", "Saturn"), "Saturn", Set.of("Mercury", "Venus"));
    private static final Map<String, Set<String>> ENEMIES = Map.of(
            "Sun", Set.of("Venus", "Saturn"), "Moon", Set.of(), "Mars", Set.of("Mercury"), "Mercury", Set.of("Moon"),
            "Jupiter", Set.of("Mercury", "Venus"), "Venus", Set.of("Sun", "Moon"), "Saturn", Set.of("Sun", "Moon", "Mars"));

    private Ashtakoota() {
    }

    public static Result match(Chart groom, Chart bride) {
        double g = moon(groom), b = moon(bride);
        List<Koota> k = score(g, b);
        return new Result(k.stream().mapToDouble(Koota::points).sum(), 36, k, groom.manglik().fromLagna(), bride.manglik().fromLagna());
    }

    static List<Koota> score(double groomMoon, double brideMoon) {
        Chart.Point g = VedicEngine.point(groomMoon), b = VedicEngine.point(brideMoon);
        int gs = g.nakshatra(), bs = b.nakshatra(), apart = (b.sign() - g.sign() + 12) % 12;
        return List.of(
                new Koota("Varna", VARNA[g.sign()] >= VARNA[b.sign()] ? 1 : 0, 1),
                new Koota("Vashya", VASHYA[vashya(g)][vashya(b)], 2),
                new Koota("Tara", tara(bs, gs) + tara(gs, bs), 3),
                new Koota("Yoni", YONI_POINTS[YONI[gs]][YONI[bs]], 4),
                new Koota("Graha Maitri", maitri(VedicEngine.SIGN_LORDS.get(g.sign()), VedicEngine.SIGN_LORDS.get(b.sign())), 5),
                new Koota("Gana", GANA_POINTS[GANA[gs]][GANA[bs]], 6),
                new Koota("Bhakoot", Set.of(1, 11, 4, 8, 5, 7).contains(apart) ? 0 : 7, 7),
                new Koota("Nadi", NADI[gs % 6] == NADI[bs % 6] ? 0 : 8, 8));
    }

    private static double moon(Chart c) {
        return c.planets().stream().filter(p -> p.name().equals("Moon")).findFirst().orElseThrow().longitude();
    }

    private static double tara(int from, int to) {
        int r = ((to - from + 27) % 27 + 1) % 9;
        return r == 3 || r == 5 || r == 7 ? 0 : 1.5;
    }

    private static int vashya(Chart.Point p) {
        boolean firstHalf = p.degree() < 15;
        return switch (p.sign()) {
            case 0, 1 -> 0;
            case 2, 5, 6, 10 -> 1;
            case 3, 11 -> 2;
            case 4 -> 3;
            case 7 -> 4;
            case 8 -> firstHalf ? 1 : 0;
            default -> firstHalf ? 0 : 2;
        };
    }

    private static double maitri(String a, String b) {
        if (a.equals(b)) return 5;
        int sum = relation(a, b) + relation(b, a); // friend 2, neutral 1, enemy -1
        return switch (sum) {
            case 4 -> 5;
            case 3 -> 4;
            case 2 -> 3;
            case 1 -> 1;
            case 0 -> 0.5;
            default -> 0;
        };
    }

    private static int relation(String a, String b) {
        return FRIENDS.get(a).contains(b) ? 2 : ENEMIES.get(a).contains(b) ? -1 : 1;
    }
}
