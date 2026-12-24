package com.consultastro.consultastro_backend.astrology;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/** Everything the engine calculated for one birth. Contains facts only, never interpretation. */
public record Chart(String engineVersion, String ayanamsaName, double ayanamsa, Instant birthUtc, String utcOffset,
                    String timezone, double latitude, double longitude, List<String> notes,
                    Point lagna, List<Planet> planets, List<House> houses, List<Aspect> aspects,
                    Map<String, Varga> vargas, List<Period> dashas, List<Period> currentDasha, Manglik manglik) {

    public record Point(double longitude, int sign, double degree, int nakshatra, int pada) {
    }

    public record Planet(String name, double longitude, int sign, double degree, int nakshatra, int pada, String nakshatraLord,
                         int house, String signLord, double speed, boolean retrograde, boolean combust, String dignity) {
    }

    public record House(int number, int sign, String lord, int lordHouse, List<String> occupants) {
    }

    public record Aspect(String planet, int fromHouse, int toHouse, List<String> onPlanets) {
    }

    public record Varga(int lagna, Map<String, Integer> planets) {
    }

    public record Period(String lord, Instant start, Instant end, List<Period> sub) {
    }

    public record Manglik(boolean fromLagna, boolean fromMoon) {
    }
}
