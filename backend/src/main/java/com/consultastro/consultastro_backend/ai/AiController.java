package com.consultastro.consultastro_backend.ai;

import com.consultastro.consultastro_backend.auth.AuthUser;
import com.consultastro.consultastro_backend.common.AppProperties;
import com.consultastro.consultastro_backend.common.Audit;
import com.consultastro.consultastro_backend.common.Db;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class AiController {

    private final AiService ai;
    private final Db db;
    private final Audit audit;
    private final AppProperties app;

    public record Ask(Long conversationId, Long birthProfileId, @NotBlank @Size(max = 2000) String question, String language) {
    }

    public record Report(@NotNull Long birthProfileId, @NotBlank String topic, String language) {
    }

    public record Prompt(@NotBlank @Size(max = 20000) String content, @Size(max = 190) String note) {
    }

    public record Try(@NotBlank @Size(max = 20000) String prompt, @NotBlank @Size(max = 2000) String question, String language) {
    }

    public record Doc(@NotBlank @Size(max = 190) String title, @NotBlank @Size(max = 200000) String content, boolean enabled) {
    }

    @PostMapping("/ai/ask")
    Map<String, Object> ask(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody Ask a) {
        return ai.ask(me, a.conversationId(), a.birthProfileId(), a.question(), a.language());
    }

    @PostMapping("/ai/report")
    Map<String, Object> report(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody Report r) {
        return ai.report(me, r.birthProfileId(), r.topic(), "hi".equals(r.language()) ? "hi" : "en");
    }

    @GetMapping("/me/conversations")
    List<Map<String, Object>> conversations(@AuthenticationPrincipal AuthUser me) {
        return db.list("SELECT id, title, birth_profile_id, created_at FROM ai_conversations WHERE user_id = ? ORDER BY id DESC LIMIT 100", me.id());
    }

    @GetMapping("/me/conversations/{id}")
    Map<String, Object> conversation(@AuthenticationPrincipal AuthUser me, @PathVariable long id) {
        var c = new LinkedHashMap<>(ai.conversation(me, id));
        c.put("messages", db.list("SELECT id, role, content, created_at FROM ai_messages WHERE conversation_id = ? ORDER BY id", id));
        return c;
    }

    @DeleteMapping("/me/conversations/{id}")
    void delete(@AuthenticationPrincipal AuthUser me, @PathVariable long id) {
        db.update("DELETE FROM ai_conversations WHERE id = ? AND user_id = ?", id, me.id());
    }

    @GetMapping("/me/reports")
    List<Map<String, Object>> reports(@AuthenticationPrincipal AuthUser me) {
        return db.list("SELECT r.id, r.topic, r.language, r.content, r.engine_version, r.created_at, p.label FROM astrology_reports r LEFT JOIN birth_profiles p ON p.id = r.birth_profile_id WHERE r.user_id = ? ORDER BY r.id DESC LIMIT 100", me.id());
    }

    @DeleteMapping("/me/reports/{id}")
    void deleteReport(@AuthenticationPrincipal AuthUser me, @PathVariable long id) {
        db.update("DELETE FROM astrology_reports WHERE id = ? AND user_id = ?", id, me.id());
    }

    // ---- owner. Usage shows totals and error codes only; customers' conversations are never exposed.

    @GetMapping("/admin/ai/overview")
    Map<String, Object> overview() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("keys", Map.of("anthropic", app.ai().ready("anthropic"), "openai", app.ai().ready("openai")));
        out.put("usage", db.one("SELECT COUNT(*) AS calls, COALESCE(SUM(input_tokens),0) AS input_tokens, COALESCE(SUM(output_tokens),0) AS output_tokens, COALESCE(SUM(cost_usd),0) AS cost_usd, COALESCE(SUM(error IS NOT NULL),0) AS errors FROM ai_usage WHERE created_at > UTC_TIMESTAMP(3) - INTERVAL 30 DAY").orElseThrow());
        out.put("daily", db.list("SELECT DATE_FORMAT(CONVERT_TZ(created_at,'+00:00','+05:30'),'%Y-%m-%d') AS day, COUNT(*) AS calls, SUM(input_tokens + output_tokens) AS tokens, SUM(cost_usd) AS cost_usd FROM ai_usage WHERE created_at > UTC_TIMESTAMP(3) - INTERVAL 30 DAY GROUP BY day ORDER BY day"));
        out.put("errors", db.list("SELECT id, kind, model, error, created_at FROM ai_usage WHERE error IS NOT NULL ORDER BY id DESC LIMIT 30"));
        out.put("activePrompt", ai.activePrompt());
        return out;
    }

    @GetMapping("/admin/ai/prompts")
    List<Map<String, Object>> prompts() {
        return db.list("SELECT version, content, note, published, created_at FROM ai_prompts ORDER BY version DESC");
    }

    @PostMapping("/admin/ai/prompts")
    Map<String, Object> savePrompt(@Valid @RequestBody Prompt p) {
        long v = db.insert("INSERT INTO ai_prompts (content, note) VALUES (?,?)", p.content(), p.note());
        audit.log("AI_PROMPT_SAVED", "ai_prompt", v, null, Map.of("note", p.note() == null ? "" : p.note()));
        return Map.of("version", v);
    }

    @PostMapping("/admin/ai/prompts/{version}/publish")
    void publish(@PathVariable int version) {
        ai.publishPrompt(version);
    }

    @PostMapping("/admin/ai/sandbox")
    Map<String, Object> sandbox(@AuthenticationPrincipal AuthUser me, @Valid @RequestBody Try t) {
        return ai.sandbox(me, t.prompt(), t.question(), t.language());
    }

    @GetMapping("/admin/ai/documents")
    List<Map<String, Object>> documents() {
        return db.list("SELECT id, title, content, enabled, created_at FROM ai_documents ORDER BY id DESC");
    }

    @PostMapping("/admin/ai/documents")
    Map<String, Object> addDocument(@Valid @RequestBody Doc d) {
        long id = db.insert("INSERT INTO ai_documents (title, content, enabled) VALUES (?,?,?)", d.title(), d.content(), d.enabled());
        audit.log("AI_DOCUMENT_ADDED", "ai_document", id, null, Map.of("title", d.title()));
        return Map.of("id", id);
    }

    @PutMapping("/admin/ai/documents/{id}")
    void editDocument(@PathVariable long id, @Valid @RequestBody Doc d) {
        db.update("UPDATE ai_documents SET title = ?, content = ?, enabled = ? WHERE id = ?", d.title(), d.content(), d.enabled(), id);
        audit.log("AI_DOCUMENT_UPDATED", "ai_document", id, null, Map.of("title", d.title(), "enabled", d.enabled()));
    }

    @DeleteMapping("/admin/ai/documents/{id}")
    void deleteDocument(@PathVariable long id) {
        db.update("DELETE FROM ai_documents WHERE id = ?", id);
        audit.log("AI_DOCUMENT_DELETED", "ai_document", id, null, null);
    }
}
