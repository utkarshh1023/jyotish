package com.consultastro.consultastro_backend.content;

import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.Audit;
import com.consultastro.consultastro_backend.common.Db;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/** Pages and articles. A future publish time on a published item is what "scheduled" means, so no job is needed. */
@Service
@RequiredArgsConstructor
public class ContentService {

    static final String LIVE = "status = 'PUBLISHED' AND (publish_at IS NULL OR publish_at <= UTC_TIMESTAMP(3))";
    static final String CARD = "id, slug, title, excerpt, cover_url, category, tags, author, featured, COALESCE(publish_at, created_at) AS published_at, CEIL((LENGTH(body) - LENGTH(REPLACE(body, ' ', ''))) / 200) AS read_minutes";

    private final Db db;
    private final Audit audit;
    private final JsonMapper json;

    public record Input(@NotBlank @Pattern(regexp = "[a-z0-9]+(-[a-z0-9]+)*", message = "Use lowercase letters, numbers and dashes") @Size(max = 160) String slug,
                        @NotBlank @Size(max = 190) String title, @Size(max = 500) String excerpt, @NotNull @Size(max = 500_000) String body, @Size(max = 500) String coverUrl,
                        @Size(max = 80) String category, @Size(max = 255) String tags, @Size(max = 120) String author, boolean featured,
                        @NotNull @Pattern(regexp = "DRAFT|PUBLISHED") String status, Instant publishAt, @Size(max = 190) String seoTitle, @Size(max = 320) String seoDescription,
                        @Size(max = 500) String canonicalUrl, @Size(max = 500) String ogImage, boolean noindex, Integer version) {
    }

    public Map<String, Object> get(long id) {
        return db.one("SELECT * FROM content_items WHERE id = ?", id).orElseThrow(() -> ApiException.notFound("This content"));
    }

    @Transactional
    public Map<String, Object> save(String type, Long id, Input in) {
        if (id == null) {
            id = db.insert("INSERT INTO content_items (type, slug, title, body) VALUES (?,?,?,'')", type, in.slug(), in.title());
            write(id, in, 1);
            audit.log(type + "_CREATED", "content", id, null, Map.of("title", in.title(), "status", in.status()));
            return get(id);
        }
        var before = db.one("SELECT * FROM content_items WHERE id = ? AND type = ? FOR UPDATE", id, type).orElseThrow(() -> ApiException.notFound("This content"));
        int version = (int) Db.id(before.get("version"));
        if (in.version() != null && in.version() != version) throw ApiException.conflict("This was edited in another window. Reload before saving.");
        db.update("INSERT IGNORE INTO content_versions (content_id, version, snapshot) VALUES (?,?,?)", id, version, json.writeValueAsString(before));
        write(id, in, version + 1);
        if (!before.get("slug").equals(in.slug()) && "PUBLISHED".equals(before.get("status"))) { // keep old links alive
            String root = "ARTICLE".equals(type) ? "/articles/" : "/p/";
            db.update("DELETE FROM redirects WHERE from_path = ?", root + in.slug());
            db.update("INSERT INTO redirects (from_path, to_path) VALUES (?,?) ON DUPLICATE KEY UPDATE to_path = VALUES(to_path)", root + before.get("slug"), root + in.slug());
        }
        boolean publishing = !before.get("status").equals(in.status());
        audit.log(type + (publishing ? "PUBLISHED".equals(in.status()) ? "_PUBLISHED" : "_UNPUBLISHED" : "_UPDATED"), "content", id,
                Map.of("title", before.get("title"), "version", version), Map.of("title", in.title(), "version", version + 1));
        return get(id);
    }

    private void write(long id, Input in, int version) {
        db.update("""
                        UPDATE content_items SET slug=?, title=?, excerpt=?, body=?, cover_url=?, category=?, tags=?, author=?, featured=?, status=?, publish_at=?, seo_title=?, seo_description=?,
                          canonical_url=?, og_image=?, noindex=?, version=?, updated_at=UTC_TIMESTAMP(3) WHERE id=?""",
                in.slug(), in.title(), in.excerpt(), in.body(), in.coverUrl(), in.category(), in.tags(), in.author(), in.featured(), in.status(),
                in.publishAt() == null && "PUBLISHED".equals(in.status()) ? Instant.now() : in.publishAt(), in.seoTitle(), in.seoDescription(), in.canonicalUrl(), in.ogImage(), in.noindex(), version, id);
    }

    public List<Map<String, Object>> versions(long id) {
        return db.list("SELECT version, created_at, JSON_UNQUOTE(JSON_EXTRACT(snapshot, '$.title')) AS title FROM content_versions WHERE content_id = ? ORDER BY version DESC", id);
    }

    @Transactional
    public Map<String, Object> restore(String type, long id, int version) {
        String snap = (String) db.one("SELECT snapshot FROM content_versions WHERE content_id = ? AND version = ?", id, version).orElseThrow(() -> ApiException.notFound("This version")).get("snapshot");
        var old = json.readTree(snap);
        ((tools.jackson.databind.node.ObjectNode) old).remove("version");
        ((tools.jackson.databind.node.ObjectNode) old).put("featured", old.path("featured").asBoolean()).put("noindex", old.path("noindex").asBoolean());
        return save(type, id, json.treeToValue(old, Input.class));
    }

    @Transactional
    public void delete(String type, long id) {
        var before = get(id);
        if (db.update("DELETE FROM content_items WHERE id = ? AND type = ?", id, type) == 0) throw ApiException.notFound("This content");
        audit.log(type + "_DELETED", "content", id, before, null);
    }
}
