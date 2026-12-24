package com.consultastro.consultastro_backend.content;

import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.Audit;
import com.consultastro.consultastro_backend.common.Db;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** Owner-editable configuration. Secrets never live here; they come from the environment. */
@Service
@RequiredArgsConstructor
public class Settings {

    /** Defaults make a fresh install usable, and keep unknown contact details empty instead of invented. */
    private static final Map<String, String> DEFAULTS = Map.of(
            "site", """
                    {"brand":"consultASTRO","logoUrl":"","faviconUrl":"","email":"","phone":"","whatsapp":"","address":"","taxId":"","currency":"INR","timezone":"Asia/Kolkata",
                     "social":{"instagram":"","youtube":"","facebook":"","x":""},"bookingPolicy":"","refundPolicy":"",
                     "maintenance":false,"maintenanceMessage":"","flags":{"ai":true,"kundli":true,"matching":true,"booking":true}}""",
            "homepage", """
                    {"banner":{"enabled":false,"text":"","link":""},
                     "hero":{"title":"Decode Your Destiny.","titleAccent":"Discover Your Universe.","subtitle":"Ancient Vedic Wisdom. Advanced AI Intelligence. Personalized Cosmic Guidance.","backgroundUrl":"","show3d":true,
                       "ctas":[{"label":"Explore Your Destiny","to":"/kundli"},{"label":"Book a Consultation","to":"/services"}]},
                     "sections":[{"id":"philosophy","enabled":true},{"id":"banners","enabled":true},{"id":"explore","enabled":true},{"id":"ai","enabled":true},{"id":"services","enabled":true},{"id":"today","enabled":true},{"id":"journey","enabled":true},{"id":"astrologer","enabled":true},{"id":"stats","enabled":true},{"id":"testimonials","enabled":true},{"id":"articles","enabled":true},{"id":"faq","enabled":true},{"id":"explorer","enabled":false},{"id":"nakshatras","enabled":false},{"id":"cta","enabled":true}],
                     "copy":{
                       "philosophy":{"chapters":[
                         {"title":"First, there was the sky.","text":"Jyotish began with people who watched the same stars for generations and wrote down what moved."},
                         {"title":"They drew it as a map.","text":"Twelve houses, nine grahas, one moment. A Kundli is the sky at your birth, folded into a square."},
                         {"title":"Now you can ask it questions.","text":"An engine calculates every position. AI explains what the tradition says about them, in plain Hindi or English."}]},
                       "explore":{"title":"Explore Vedic astrology","text":"Eight ways into the same chart. Most of them are free."},
                       "ai":{"title":"Where Ancient Astrology Meets Artificial Intelligence.","text":"The AI never guesses a position. It reads a finished calculation, like the one below for this very minute."},
                       "services":{"title":"Sit down with an astrologer","text":"Bring one question or your whole chart."},
                       "journey":{"title":"From birth details to a real conversation","steps":[
                         {"title":"Enter your birth details","text":"Date, clock time and place. Old timezone changes are worked out for you."},
                         {"title":"AI analyzes your chart","text":"Positions, houses and dashas are calculated first, then read together."},
                         {"title":"Explore your insights","text":"Open any planet, house or period and see what it traditionally means."},
                         {"title":"Connect with an astrologer","text":"Pick a time and talk it through with a person."}]},
                       "astrologer":{"title":"Meet your astrologer","text":""},
                       "testimonials":{"title":"In their words","text":""},
                       "articles":{"title":"From the reading room","text":"Jyotish explained one idea at a time."},
                       "cta":{"title":"Your Stars Have a Story. Let's Discover It.","text":"","button":"Begin Your Journey","to":"/kundli"},
                       "newsletter":{"title":"One letter a month","text":"New articles and the sky ahead. No daily horoscopes."}},
                     "banners":[],"stats":[],"testimonials":[],"faq":[],"footerText":""}""",
            "seo", """
                    {"titleSuffix":" | consultASTRO","defaultDescription":"Vedic Kundli, dasha and compatibility calculations with AI explanations and human consultations.","defaultImage":"","allowIndexing":true,"extraSitemapPaths":[]}""",
            "astrology", """
                    {"ayanamsas":["LAHIRI","RAMAN","KRISHNAMURTI"],"defaultAyanamsa":"LAHIRI","chartStyles":["north","south","east"],"vargas":["D1","D9","D10","D7","D12"]}""",
            "ai", """
                    {"enabled":true,"provider":"anthropic","model":"claude-sonnet-5-6","maxTokens":1200,"dailyLimit":20,"inputPricePerMillion":0,"outputPricePerMillion":0,"languages":["en","hi"]}""");

    private final Db db;
    private final JsonMapper json;
    private final Audit audit;

    public JsonNode get(String name) {
        String fallback = DEFAULTS.get(name);
        if (fallback == null) throw ApiException.notFound("This setting");
        ObjectNode standard = (ObjectNode) json.readTree(fallback);
        return db.one("SELECT value FROM settings WHERE name = ?", name).map(r -> withNewFields(standard, (ObjectNode) json.readTree((String) r.get("value")))).orElse(standard);
    }

    /** Settings saved by an earlier version gain the fields and home page sections added since; what the owner chose stays. */
    static ObjectNode withNewFields(ObjectNode standard, ObjectNode saved) {
        for (var e : standard.properties()) {
            JsonNode have = saved.get(e.getKey());
            if (have == null) saved.set(e.getKey(), e.getValue());
            else if (e.getKey().equals("copy") || e.getKey().equals("hero")) withNewFields((ObjectNode) e.getValue(), (ObjectNode) have);
            else if (e.getKey().equals("sections")) {
                Set<String> known = new HashSet<>();
                have.forEach(s -> known.add(s.path("id").asString("")));
                e.getValue().forEach(s -> {
                    if (!known.contains(s.path("id").asString())) ((ArrayNode) have).add(s);
                });
            }
        }
        return saved;
    }

    /** Every link typed for the home page must be a page of this site or an https address, so a javascript: link can never be saved. */
    private static void links(JsonNode n) {
        if (n.isObject()) for (var e : n.properties()) {
            String v = e.getValue().isString() ? e.getValue().asString() : "";
            if (Set.of("to", "link").contains(e.getKey()) && !v.isEmpty() && !v.matches("(/(?!/)|https://).*")) throw ApiException.bad("\"" + v + "\" is not a link. Start it with / or https://");
        }
        n.forEach(Settings::links);
    }

    @Transactional
    public JsonNode put(String name, JsonNode value) {
        JsonNode before = get(name);
        if (!value.isObject()) throw ApiException.bad("The setting must be an object");
        for (String field : before.propertyNames()) if (!value.has(field)) throw ApiException.bad("\"" + field + "\" is missing");
        if (name.equals("homepage")) links(value);
        if (name.equals("ai")) {
            if (!Set.of("anthropic", "openai").contains(value.path("provider").asString(""))) throw ApiException.bad("The provider must be anthropic or openai");
            if (value.path("maxTokens").asInt(0) < 100 || value.path("maxTokens").asInt(0) > 8000) throw ApiException.bad("The response limit must be between 100 and 8000 tokens");
            if (value.path("dailyLimit").asInt(-1) < 0) throw ApiException.bad("The daily limit cannot be negative");
        }
        db.update("INSERT INTO settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)", name, json.writeValueAsString(value));
        audit.log("SETTINGS_UPDATED", "settings", name, before, value);
        return value;
    }
}
