package com.consultastro.consultastro_backend.content;

import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.AppProperties;
import com.consultastro.consultastro_backend.common.Db;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.util.HtmlUtils;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/public")
@RequiredArgsConstructor
public class PublicController {

    private final Db db;
    private final Settings settings;
    private final AppProperties app;

    public record Contact(@NotBlank @Size(max = 120) String name, @NotBlank @Email @Size(max = 190) String email, @NotBlank @Size(max = 4000) String message) {
    }

    @GetMapping("/health")
    Map<String, String> health() {
        db.count("SELECT 1");
        return Map.of("status", "ok");
    }

    @GetMapping("/site")
    Map<String, Object> site() {
        return Map.of("site", settings.get("site"), "homepage", settings.get("homepage"), "seo", settings.get("seo"), "astrology", settings.get("astrology"));
    }

    @GetMapping("/articles")
    Map<String, Object> articles(@RequestParam(required = false) String q, @RequestParam(required = false) String category, @RequestParam(required = false) String tag,
                                 @RequestParam(required = false) Boolean featured, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "9") int size) {
        var where = new Db.Where().and("type = 'ARTICLE'").and(ContentService.LIVE).like(q, "title", "excerpt", "body").and("category = ?", category)
                .and("FIND_IN_SET(?, REPLACE(tags, ', ', ',')) > 0", tag).and("featured = ?", featured);
        return Map.of("page", db.page(ContentService.CARD, "FROM content_items", where, "COALESCE(publish_at, created_at) DESC, id DESC", page, size),
                "categories", db.list("SELECT category AS name, COUNT(*) AS total FROM content_items WHERE type = 'ARTICLE' AND category <> '' AND " + ContentService.LIVE + " GROUP BY category ORDER BY total DESC"));
    }

    @GetMapping("/articles/{slug}")
    Map<String, Object> article(@PathVariable String slug) {
        var a = item("ARTICLE", slug);
        a.put("related", db.list("SELECT " + ContentService.CARD + " FROM content_items WHERE type = 'ARTICLE' AND id <> ? AND " + ContentService.LIVE + " ORDER BY category <=> ? DESC, COALESCE(publish_at, created_at) DESC LIMIT 3", a.get("id"), a.get("category")));
        return a;
    }

    @GetMapping("/pages/{slug}")
    Map<String, Object> page(@PathVariable String slug) {
        return item("PAGE", slug);
    }

    private Map<String, Object> item(String type, String slug) {
        return db.one("SELECT " + ContentService.CARD + ", body, seo_title, seo_description, canonical_url, og_image, noindex, updated_at FROM content_items WHERE type = ? AND slug = ? AND " + ContentService.LIVE, type, slug)
                .orElseThrow(() -> ApiException.notFound("This page"));
    }

    @GetMapping("/redirect")
    Map<String, Object> redirect(@RequestParam String path) {
        return db.one("SELECT to_path FROM redirects WHERE from_path = ?", path).orElseThrow(() -> ApiException.notFound("This page"));
    }

    @GetMapping("/astrologers")
    List<Map<String, Object>> astrologers() {
        return db.list("SELECT id, name, bio, languages, specialities, experience_years, photo_url, timezone, EXISTS (SELECT 1 FROM astrologer_hours h WHERE h.astrologer_id = astrologers.id) AS bookable FROM astrologers WHERE active = 1 ORDER BY id");
    }

    @PostMapping("/contact")
    void contact(@Valid @RequestBody Contact c) {
        db.insert("INSERT INTO support_messages (name, email, message) VALUES (?,?,?)", c.name(), c.email(), c.message());
    }

    public record Subscribe(@NotBlank @Email @Size(max = 190) String email, @jakarta.validation.constraints.Pattern(regexp = "en|hi") String language) {
    }

    /** The answer is the same whether or not the address was already on the list. */
    @PostMapping("/newsletter")
    void subscribe(@Valid @RequestBody Subscribe s) {
        db.update("INSERT IGNORE INTO newsletter_subscribers (email, language) VALUES (?, ?)", s.email().trim().toLowerCase(java.util.Locale.ROOT), "hi".equals(s.language()) ? "hi" : "en");
    }

    @GetMapping(value = "/robots.txt", produces = MediaType.TEXT_PLAIN_VALUE)
    String robots() {
        return settings.get("seo").path("allowIndexing").asBoolean(true)
                ? "User-agent: *\nDisallow: /admin\nDisallow: /dashboard\nDisallow: /payment\nSitemap: " + app.siteUrl() + "/sitemap.xml\n" : "User-agent: *\nDisallow: /\n";
    }

    @GetMapping(value = "/sitemap.xml", produces = MediaType.APPLICATION_XML_VALUE)
    String sitemap() {
        Map<String, String> urls = new LinkedHashMap<>();
        for (String p : new String[]{"", "/kundli", "/ai-astrology", "/compatibility", "/services", "/pricing", "/astrologers", "/career-astrology", "/education-astrology", "/finance-astrology",
                "/dasha", "/nakshatras", "/planets", "/articles", "/about", "/contact", "/faq", "/privacy", "/terms"}) urls.put(p, null);
        settings.get("seo").path("extraSitemapPaths").forEach(p -> urls.put(p.asString(), null));
        for (var r : db.list("SELECT slug FROM services WHERE active = 1 AND deleted_at IS NULL")) urls.put("/services/" + r.get("slug"), null);
        for (var r : db.list("SELECT type, slug, updated_at FROM content_items WHERE noindex = 0 AND " + ContentService.LIVE))
            urls.put(("ARTICLE".equals(r.get("type")) ? "/articles/" : "/p/") + r.get("slug"), r.get("updatedAt").toString());
        StringBuilder s = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n");
        urls.forEach((p, at) -> s.append("<url><loc>").append(HtmlUtils.htmlEscape(app.siteUrl() + p)).append("</loc>").append(at == null ? "" : "<lastmod>" + at + "</lastmod>").append("</url>\n"));
        return s.append("</urlset>\n").toString();
    }
}
