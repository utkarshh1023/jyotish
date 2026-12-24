package com.consultastro.consultastro_backend.astrology;

import org.springframework.stereotype.Component;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Birthplace search over the bundled GeoNames list (CC BY 4.0), largest places first. */
@Component
public class Places {

    public record Place(String name, String country, double latitude, double longitude, String timezone, String hindi) {
    }

    private record Entry(Place place, String key) {
    }

    private final List<Entry> all;

    public Places() {
        all = Ephemeris.read("/astro/cities.tsv").stream().map(l -> {
            String[] c = l.split("\t", -1);
            return new Entry(new Place(c[0], c[1], Double.parseDouble(c[2]), Double.parseDouble(c[3]), c[4], c[5]), key(c[0]));
        }).toList();
    }

    public List<Place> search(String text) {
        String q = key(text.split(",")[0]);
        if (q.length() < 2) return List.of();
        List<Place> starts = new ArrayList<>(), contains = new ArrayList<>();
        for (Entry e : all) {
            if (e.key().startsWith(q) || !e.place().hindi().isEmpty() && e.place().hindi().startsWith(q)) starts.add(e.place());
            else if (contains.size() < 8 && e.key().contains(q)) contains.add(e.place());
            if (starts.size() == 8) break;
        }
        starts.addAll(contains);
        return starts.subList(0, Math.min(8, starts.size()));
    }

    private static String key(String s) {
        // Only Latin accents are folded; Devanagari vowel signs are also combining marks and must stay.
        return Normalizer.normalize(s.trim().toLowerCase(Locale.ROOT), Normalizer.Form.NFD).replaceAll("[\\u0300-\\u036f]", "");
    }
}
