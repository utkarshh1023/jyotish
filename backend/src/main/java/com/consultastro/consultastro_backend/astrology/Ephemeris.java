package com.consultastro.consultastro_backend.astrology;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import static java.lang.Math.*;

/**
 * Apparent geocentric positions, on the true ecliptic and equinox of date.
 *
 * <p>Java port of the parts of Astronomy Engine 2.1.19 that a birth chart needs (MIT licence,
 * copyright (c) 2019-2025 Don Cross, https://github.com/cosinekitty/astronomy): truncated VSOP87 for the
 * planets, Brown's lunar theory for the Moon, IAU 2006 precession and abridged IAU 2000B nutation.
 * It carries no copyleft or per-seat licence, unlike Swiss Ephemeris (AGPL or paid).
 */
final class Ephemeris {

    enum Body {SUN, MOON, MERCURY, VENUS, MARS, JUPITER, SATURN}

    private static final double PI2 = 2 * PI, ARC = 3600 * 180 / PI, ASEC2RAD = PI / (180 * 3600);
    private static final double LIGHT_AU_PER_DAY = 173.1446326846693;
    /** planet -> [lon|lat|rad] -> power of t -> terms{amplitude, phase, frequency} */
    private static final Map<Planet, List<List<List<double[]>>>> VSOP = new EnumMap<>(Planet.class);
    private static final List<double[]> MOON = new ArrayList<>();

    private enum Planet {MERCURY, VENUS, EARTH, MARS, JUPITER, SATURN}

    static {
        List<double[]> terms = null;
        for (String line : read("/astro/vsop87.txt")) {
            String[] p = line.split(" ");
            if (p[0].equals("@")) {
                var coords = VSOP.computeIfAbsent(Planet.valueOf(p[1].toUpperCase()),
                        k -> List.of(new ArrayList<>(), new ArrayList<>(), new ArrayList<>()));
                terms = new ArrayList<>();
                coords.get(List.of("lon", "lat", "rad").indexOf(p[2])).add(terms);
            } else {
                Objects.requireNonNull(terms).add(numbers(p));
            }
        }
        for (String line : read("/astro/moon.txt")) MOON.add(numbers(line.split(" ")));
    }

    private final double ut;
    private final double tt;
    private final double dpsi;      // nutation in longitude, arcseconds
    private final double meanObliquity, trueObliquity; // degrees

    private Ephemeris(double ut) {
        this.ut = ut;
        this.tt = ut + deltaT(ut) / 86400;
        double t = tt / 36525;
        double elp = arcsec(1287104.79305 + t * 129596581.0481);
        double f = arcsec(335779.526232 + t * 1739527262.8478);
        double d = arcsec(1072260.70369 + t * 1602961601.2090);
        double om = arcsec(450160.398036 - t * 6962890.5431);
        double dp = (-172064161.0 - 174666.0 * t) * sin(om) + 33386.0 * cos(om);
        double de = (92052331.0 + 9086.0 * t) * cos(om) + 15377.0 * sin(om);
        double a = 2 * (f - d + om);
        dp += (-13170906.0 - 1675.0 * t) * sin(a) - 13696.0 * cos(a);
        de += (5730336.0 - 3015.0 * t) * cos(a) - 4587.0 * sin(a);
        a = 2 * (f + om);
        dp += (-2276413.0 - 234.0 * t) * sin(a) + 2796.0 * cos(a);
        de += (978459.0 - 485.0 * t) * cos(a) + 1374.0 * sin(a);
        a = 2 * om;
        dp += (2074554.0 + 207.0 * t) * sin(a) - 698.0 * cos(a);
        de += (-897492.0 + 470.0 * t) * cos(a) - 291.0 * sin(a);
        dp += (1475877.0 - 3633.0 * t) * sin(elp) + 11817.0 * cos(elp);
        de += (73871.0 - 184.0 * t) * cos(elp) - 1924.0 * sin(elp);
        this.dpsi = -0.000135 + dp * 1e-7;
        double deps = 0.000388 + de * 1e-7;
        this.meanObliquity = (((((-0.0000000434 * t - 0.000000576) * t + 0.00200340) * t - 0.0001831) * t - 46.836769) * t + 84381.406) / 3600;
        this.trueObliquity = meanObliquity + deps / 3600;
    }

    static Ephemeris at(Instant instant) {
        // days since 2000-01-01T12:00Z
        return new Ephemeris((instant.getEpochSecond() + instant.getNano() / 1e9 - 946728000L) / 86400.0);
    }

    Ephemeris plusDays(double days) {
        return new Ephemeris(ut + days);
    }

    /** Julian centuries (TT) since J2000. */
    double centuries() {
        return tt / 36525;
    }

    double nutationDegrees() {
        return dpsi / 3600;
    }

    /** Apparent tropical longitude, degrees [0, 360). */
    double longitude(Body body) {
        if (body == Body.MOON) return norm(moonMeanLongitude() + nutationDegrees());
        // Earth and planet are both taken at the light-emission time, which accounts for light travel and aberration together.
        double[] geo = null;
        double lt = 0;
        for (int i = 0; i < 10; i++) {
            double[] earth = helio(Planet.EARTH, tt - lt);
            double[] target = body == Body.SUN ? new double[3] : helio(Planet.valueOf(body.name()), tt - lt);
            geo = new double[]{target[0] - earth[0], target[1] - earth[1], target[2] - earth[2]};
            double next = sqrt(geo[0] * geo[0] + geo[1] * geo[1] + geo[2] * geo[2]) / LIGHT_AU_PER_DAY;
            boolean done = abs(next - lt) < 1e-9;
            lt = next;
            if (done) break;
        }
        double[] q = precess(geo);
        double e = toRadians(meanObliquity);
        double y = q[1] * cos(e) + q[2] * sin(e);
        return norm(toDegrees(atan2(y, q[0])) + nutationDegrees());
    }

    /** Mean ascending lunar node (Rahu), tropical, referred to the true equinox like the planets. */
    double meanNode() {
        double t = centuries();
        return norm(125.0445479 - 1934.1362891 * t + 0.0020754 * t * t + t * t * t / 467441 - t * t * t * t / 60616000 + nutationDegrees());
    }

    double ascendant(double latitude, double longitude) {
        double t = tt / 36525;
        double era = 360 * (((0.7790572732640 + 0.00273781191135448 * ut) % 1 + ut % 1) % 1);
        double gmst = era + (0.014506 + ((((-0.0000000368 * t - 0.000029956) * t - 0.00000044) * t + 1.3915817) * t + 4612.156534) * t) / 3600;
        double ramc = toRadians(gmst + dpsi * cos(toRadians(meanObliquity)) / 3600 + longitude);
        double e = toRadians(trueObliquity);
        return norm(toDegrees(atan2(cos(ramc), -(sin(ramc) * cos(e) + tan(toRadians(latitude)) * sin(e)))));
    }

    // ------------------------------------------------------------------ internals

    private static double[] helio(Planet planet, double tt) {
        double t = tt / 365250;
        var m = VSOP.get(planet);
        double lon = series(m.get(0), t, true), lat = series(m.get(1), t, false), r = series(m.get(2), t, false);
        double x = r * cos(lat) * cos(lon), y = r * cos(lat) * sin(lon), z = r * sin(lat);
        return new double[]{
                x + 0.000000440360 * y - 0.000000190919 * z,
                -0.000000479966 * x + 0.917482137087 * y - 0.397776982902 * z,
                0.397776982902 * y + 0.917482137087 * z};
    }

    private static double series(List<List<double[]>> powers, double t, boolean angle) {
        double tp = 1, sum = 0;
        for (var terms : powers) {
            double s = 0;
            for (double[] c : terms) s += c[0] * cos(c[1] + c[2] * t);
            s *= tp;
            sum += angle ? s % PI2 : s;
            tp *= t;
        }
        return sum;
    }

    /** J2000 equator to mean equator of date. */
    private double[] precess(double[] v) {
        double t = tt / 36525, eps0 = 84381.406;
        double psi = ((((-0.0000000951 * t + 0.000132851) * t - 0.00114045) * t - 1.0790069) * t + 5038.481507) * t * ASEC2RAD;
        double omega = (((((0.0000003337 * t - 0.000000467) * t - 0.00772503) * t + 0.0512623) * t - 0.025754) * t + eps0) * ASEC2RAD;
        double chi = ((((-0.0000000560 * t + 0.000170663) * t - 0.00121197) * t - 2.3814292) * t + 10.556403) * t * ASEC2RAD;
        double sa = sin(eps0 * ASEC2RAD), ca = cos(eps0 * ASEC2RAD), sb = sin(-psi), cb = cos(-psi);
        double sc = sin(-omega), cc = cos(-omega), sd = sin(chi), cd = cos(chi);
        return new double[]{
                (cd * cb - sb * sd * cc) * v[0] + (cd * sb * ca + sd * cc * cb * ca - sa * sd * sc) * v[1] + (cd * sb * sa + sd * cc * cb * sa + ca * sd * sc) * v[2],
                (-sd * cb - sb * cd * cc) * v[0] + (-sd * sb * ca + cd * cc * cb * ca - sa * cd * sc) * v[1] + (-sd * sb * sa + cd * cc * cb * sa + ca * cd * sc) * v[2],
                sb * sc * v[0] + (-sc * cb * ca - sa * cc) * v[1] + (-sc * cb * sa + cc * ca) * v[2]};
    }

    /** Moon's longitude on the mean ecliptic and equinox of date, degrees. */
    private double moonMeanLongitude() {
        double t = tt / 36525, t2 = t * t;
        double s1 = sine(0.19833 + 0.05611 * t), s2 = sine(0.27869 + 0.04508 * t), s3 = sine(0.16827 - 0.36903 * t);
        double s4 = sine(0.34734 - 5.37261 * t), s5 = sine(0.10498 - 5.37899 * t), s6 = sine(0.42681 - 0.41855 * t), s7 = sine(0.14943 - 5.37511 * t);
        double dl0 = 0.84 * s1 + 0.31 * s2 + 14.27 * s3 + 7.26 * s4 + 0.28 * s5 + 0.24 * s6;
        double dl = 2.94 * s1 + 0.31 * s2 + 14.27 * s3 + 9.34 * s4 + 1.12 * s5 + 0.83 * s6;
        double dls = -6.40 * s1 - 1.89 * s6;
        double df = 0.21 * s1 + 0.31 * s2 + 14.27 * s3 - 88.70 * s4 - 15.30 * s5 + 0.24 * s6 - 1.86 * s7;
        double dgam = -3332e-9 * sine(0.59734 - 5.37261 * t) - 539e-9 * sine(0.35498 - 5.37899 * t) - 64e-9 * sine(0.39943 - 5.37511 * t);
        double l0 = PI2 * frac(0.60643382 + 1336.85522467 * t - 0.00000313 * t2) + dl0 / ARC;
        double l = PI2 * frac(0.37489701 + 1325.55240982 * t + 0.00002565 * t2) + dl / ARC;
        double ls = PI2 * frac(0.99312619 + 99.99735956 * t - 0.00000044 * t2) + dls / ARC;
        double f = PI2 * frac(0.25909118 + 1342.22782980 * t - 0.00000892 * t2) + df / ARC;
        double d = PI2 * frac(0.82736186 + 1236.85308708 * t - 0.00000397 * t2) + (dl0 - dls) / ARC;
        double[] fac = {1.000002208, 0.997504612 - 0.002495388 * t, 1.000002708 + 139.978 * dgam, 1.0};
        double lam = 0;
        for (double[] m : MOON) {
            double amp = pow(fac[0], abs(m[4])) * pow(fac[1], abs(m[5])) * pow(fac[2], abs(m[6]));
            lam += m[0] * amp * sin(m[4] * l + m[5] * ls + m[6] * f + m[7] * d);
        }
        lam += 0.82 * sine(0.7736 - 62.5512 * t) + 0.31 * sine(0.0466 - 125.1025 * t) + 0.35 * sine(0.5785 - 25.1042 * t)
                + 0.66 * sine(0.4591 + 1335.8075 * t) + 0.64 * sine(0.3130 - 91.5680 * t) + 1.14 * sine(0.1480 + 1331.2898 * t)
                + 0.21 * sine(0.5918 + 1056.5859 * t) + 0.44 * sine(0.5784 + 1322.8595 * t) + 0.24 * sine(0.2275 - 5.7374 * t)
                + 0.28 * sine(0.2965 + 2.6929 * t) + 0.33 * sine(0.3132 + 6.3368 * t);
        return 360 * frac((l0 + lam / ARC) / PI2);
    }

    /** TT-UT in seconds: Espenak and Meeus polynomials, 1800-2150. */
    private static double deltaT(double ut) {
        double y = 2000 + (ut - 14) / 365.24217, u;
        if (y < 1860) {
            u = y - 1800;
            return poly(u, 13.72, -0.332447, 0.0068612, 0.0041116, -0.00037436, 0.0000121272, -0.0000001699, 0.000000000875);
        }
        if (y < 1900) return poly(y - 1860, 7.62, 0.5737, -0.251754, 0.01680668, -0.0004473624, 1 / 233174.0);
        if (y < 1920) return poly(y - 1900, -2.79, 1.494119, -0.0598939, 0.0061966, -0.000197);
        if (y < 1941) return poly(y - 1920, 21.20, 0.84493, -0.076100, 0.0020936);
        if (y < 1961) return poly(y - 1950, 29.07, 0.407, -1 / 233.0, 1 / 2547.0);
        if (y < 1986) return poly(y - 1975, 45.45, 1.067, -1 / 260.0, -1 / 718.0);
        if (y < 2005) return poly(y - 2000, 63.86, 0.3345, -0.060374, 0.0017275, 0.000651814, 0.00002373599);
        if (y < 2050) return poly(y - 2000, 62.92, 0.32217, 0.005589);
        u = (y - 1820) / 100;
        return -20 + 32 * u * u - 0.5628 * (2150 - y);
    }

    private static double poly(double u, double... c) {
        double r = 0;
        for (int i = c.length - 1; i >= 0; i--) r = r * u + c[i];
        return r;
    }

    private static double arcsec(double v) {
        return (v % 1296000) * ASEC2RAD;
    }

    private static double sine(double turns) {
        return sin(PI2 * turns);
    }

    private static double frac(double x) {
        return x - floor(x);
    }

    static double norm(double deg) {
        double d = deg % 360;
        return d < 0 ? d + 360 : d;
    }

    private static double[] numbers(String[] parts) {
        double[] out = new double[parts.length];
        for (int i = 0; i < parts.length; i++) out[i] = Double.parseDouble(parts[i]);
        return out;
    }

    static List<String> read(String resource) {
        try (var in = new BufferedReader(new InputStreamReader(
                Objects.requireNonNull(Ephemeris.class.getResourceAsStream(resource), resource), StandardCharsets.UTF_8))) {
            return in.lines().filter(l -> !l.isBlank() && !l.startsWith("#")).toList();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
