package com.consultastro.consultastro_backend.notification;

import org.springframework.web.util.HtmlUtils;

import java.util.Map;

/** One HTML layout for every email. Tables and inline styles, because mail apps drop everything else. */
final class EmailPage {

    private EmailPage() {
    }

    static String of(String brand, String site, String text, Map<String, String> rows, String button, String path) {
        StringBuilder words = new StringBuilder(), table = new StringBuilder();
        for (String p : text.strip().split("\\n\\s*\\n"))
            words.append("<p style=\"margin:0 0 16px\">").append(esc(p).replaceAll("(https?://[^\\s<]+)", "<a href=\"$1\" style=\"color:#5B35C9\">$1</a>").replace("\n", "<br>")).append("</p>");
        rows.forEach((k, v) -> table.append("<tr><td style=\"padding:10px 16px 10px 0;color:#5E6480;border-top:1px solid #E4E1F0;vertical-align:top\">").append(esc(k))
                .append("</td><td style=\"padding:10px 0;border-top:1px solid #E4E1F0;font-weight:600\">").append(esc(v)).append("</td></tr>"));
        String details = rows.isEmpty() ? "" : "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"margin:8px 0 24px;font-size:16px;border-bottom:1px solid #E4E1F0\">" + table + "</table>";
        String link = button == null ? "" : "<p style=\"margin:0 0 8px\"><a href=\"" + esc(site + path) + "\" style=\"display:inline-block;padding:13px 26px;border-radius:999px;background:#1F1A5E;color:#FFFFFF;text-decoration:none;font-weight:600\">" + esc(button) + "</a></p>";
        return """
                <!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
                <body style="margin:0;padding:0;background:#EEF0FA">
                <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="background:#EEF0FA"><tr><td align="center" style="padding:24px 12px">
                <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#FFFFFF;border-radius:14px;overflow:hidden;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:1.55;color:#14172E">
                <tr><td style="background:#10172A;padding:22px 32px;font-family:Georgia,serif;font-size:24px;color:#F5F3EF"><a href="%s" style="color:#F5F3EF;text-decoration:none"><span style="color:#D6B36A">&#9671;</span>&nbsp; %s</a></td></tr>
                <tr><td style="padding:32px 32px 28px">%s%s%s</td></tr>
                </table></td></tr></table></body></html>
                """.formatted(esc(site), esc(brand), words, details, link);
    }

    private static String esc(String s) {
        return s == null ? "" : HtmlUtils.htmlEscape(s, "UTF-8");
    }
}
