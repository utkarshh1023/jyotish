package com.consultastro.consultastro_backend.ai;

import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.AppProperties;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Talks to Anthropic's Messages API or any OpenAI-compatible chat API. Keys stay on the server. */
@Slf4j
@Component
public class AiClient {

    public record Message(String role, String content) {
    }

    public record Reply(String text, int inputTokens, int outputTokens) {
    }

    private final AppProperties app;
    private final RestClient http;

    public AiClient(AppProperties app) {
        this.app = app;
        var f = new JdkClientHttpRequestFactory();
        f.setReadTimeout(Duration.ofSeconds(90));
        http = RestClient.builder().requestFactory(f).build();
    }

    public Reply ask(String provider, String model, int maxTokens, String system, List<Message> messages) {
        if (!app.ai().ready(provider)) throw ApiException.notConfigured("The AI assistant");
        try {
            if ("openai".equals(provider)) {
                List<Message> all = new ArrayList<>(List.of(new Message("system", system)));
                all.addAll(messages);
                JsonNode r = http.post().uri(app.ai().openaiUrl() + "/v1/chat/completions").header(HttpHeaders.AUTHORIZATION, "Bearer " + app.ai().openaiKey()).contentType(MediaType.APPLICATION_JSON)
                        .body(Map.of("model", model, "max_completion_tokens", maxTokens, "messages", all)).retrieve().body(JsonNode.class);
                return checked(r.at("/choices/0/message/content").asString(""), r.at("/usage/prompt_tokens").asInt(0), r.at("/usage/completion_tokens").asInt(0));
            }
            JsonNode r = http.post().uri(app.ai().anthropicUrl() + "/v1/messages").header("x-api-key", app.ai().anthropicKey()).header("anthropic-version", "2023-06-01").contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("model", model, "max_tokens", maxTokens, "system", system, "messages", messages)).retrieve().body(JsonNode.class);
            StringBuilder text = new StringBuilder();
            for (JsonNode part : r.path("content")) if ("text".equals(part.path("type").asString(""))) text.append(part.path("text").asString(""));
            return checked(text.toString(), r.at("/usage/input_tokens").asInt(0), r.at("/usage/output_tokens").asInt(0));
        } catch (RestClientException e) {
            log.error("AI provider call failed: {}", e.getMessage());
            throw new ApiException(HttpStatus.BAD_GATEWAY, "AI_UNAVAILABLE", "The AI assistant is not responding right now. Please try again shortly.");
        }
    }

    private static Reply checked(String text, int in, int out) {
        if (text.isBlank()) throw new ApiException(HttpStatus.BAD_GATEWAY, "AI_EMPTY", "The AI assistant returned an empty answer. Please try again.");
        return new Reply(text, in, out);
    }
}
