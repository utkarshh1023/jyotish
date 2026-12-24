package com.consultastro.consultastro_backend.content;

import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.Audit;
import com.consultastro.consultastro_backend.common.Db;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;

/**
 * Images are decoded and written out again, which drops anything hidden in the upload. The type is decided from the
 * content, never from the file name. Files live in MySQL, so they survive redeploys on hosts with throwaway disks.
 */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class MediaController {

    private static final long MAX_PIXELS = 25_000_000;
    private final Db db;
    private final Audit audit;

    public record Meta(@NotBlank @Size(max = 190) String name, @Size(max = 80) String folder, @Size(max = 255) String altText) {
    }

    @GetMapping("/media/{id}")
    ResponseEntity<byte[]> file(@PathVariable String id, @RequestParam(defaultValue = "full") String size) {
        var m = db.one("SELECT mime, " + ("small".equals(size) ? "COALESCE(small, data)" : "data") + " AS body FROM media WHERE id = ?", id).orElseThrow(() -> ApiException.notFound("This file"));
        String mime = (String) m.get("mime");
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(mime)).cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
                .header("X-Content-Type-Options", "nosniff").header("Content-Disposition", mime.startsWith("image/") ? "inline" : "attachment").body((byte[]) m.get("body"));
    }

    @GetMapping("/admin/media")
    Db.Page all(@RequestParam(required = false) String q, @RequestParam(required = false) String folder, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "24") int size) {
        return db.page("id, name, folder, mime, size_bytes, width, height, alt_text, created_at, CONCAT('/api/v1/media/', id) AS url", "FROM media", new Db.Where().like(q, "name", "alt_text").and("folder = ?", folder), "created_at DESC", page, size);
    }

    @PostMapping("/admin/media")
    Map<String, Object> upload(@RequestParam MultipartFile file, @RequestParam(defaultValue = "") String folder, @RequestParam(defaultValue = "") String altText) throws IOException {
        byte[] in = file.getBytes();
        String id = UUID.randomUUID().toString(), name = file.getOriginalFilename() == null ? "file" : file.getOriginalFilename().replaceAll("[\\p{Cntrl}/\\\\]", "_");
        name = name.substring(Math.max(0, name.length() - 190));
        boolean png = starts(in, 0x89, 'P', 'N', 'G'), jpg = starts(in, 0xFF, 0xD8, 0xFF);
        if (png || jpg) {
            checkPixels(in);
            BufferedImage img = ImageIO.read(new ByteArrayInputStream(in));
            if (img == null) throw ApiException.bad("This image could not be read");
            byte[] full = write(fit(img, 2000, png), png), small = write(fit(img, 640, png), png);
            db.insert("INSERT INTO media (id, name, folder, mime, size_bytes, width, height, alt_text, data, small) VALUES (?,?,?,?,?,?,?,?,?,?)", id, name, folder, png ? "image/png" : "image/jpeg", full.length, img.getWidth(), img.getHeight(), altText, full, small);
        } else if (starts(in, '%', 'P', 'D', 'F', '-')) {
            db.insert("INSERT INTO media (id, name, folder, mime, size_bytes, alt_text, data) VALUES (?,?,?,'application/pdf',?,?,?)", id, name, folder, in.length, altText, in);
        } else throw ApiException.bad("Only JPG, PNG and PDF files can be uploaded");
        audit.log("MEDIA_UPLOADED", "media", id, null, Map.of("name", name));
        return Map.of("id", id, "url", "/api/v1/media/" + id, "name", name);
    }

    @PutMapping("/admin/media/{id}")
    void rename(@PathVariable String id, @Valid @RequestBody Meta m) {
        db.update("UPDATE media SET name = ?, folder = ?, alt_text = ? WHERE id = ?", m.name(), m.folder() == null ? "" : m.folder(), m.altText(), id);
    }

    @DeleteMapping("/admin/media/{id}")
    void delete(@PathVariable String id) {
        String like = "%" + UUID.fromString(id) + "%";
        long used = db.count("SELECT (SELECT COUNT(*) FROM content_items WHERE CONCAT_WS(' ', body, cover_url, og_image) LIKE ?) + (SELECT COUNT(*) FROM services WHERE deleted_at IS NULL AND image_url LIKE ?) + (SELECT COUNT(*) FROM astrologers WHERE photo_url LIKE ?) + (SELECT COUNT(*) FROM settings WHERE value LIKE ?)", like, like, like, like);
        if (used > 0) throw ApiException.conflict("This file is still used in " + used + " place(s)");
        if (db.update("DELETE FROM media WHERE id = ?", id) > 0) audit.log("MEDIA_DELETED", "media", id, null, null);
    }

    private static void checkPixels(byte[] in) throws IOException {
        try (var s = ImageIO.createImageInputStream(new ByteArrayInputStream(in))) {
            var readers = ImageIO.getImageReaders(s);
            if (!readers.hasNext()) throw ApiException.bad("This image could not be read");
            var r = readers.next();
            try {
                r.setInput(s);
                if ((long) r.getWidth(0) * r.getHeight(0) > MAX_PIXELS) throw ApiException.bad("This image is too large. Please keep it under 25 megapixels.");
            } finally {
                r.dispose();
            }
        }
    }

    private static BufferedImage fit(BufferedImage in, int max, boolean alpha) {
        double k = Math.min(1, (double) max / Math.max(in.getWidth(), in.getHeight()));
        BufferedImage out = new BufferedImage(Math.max(1, (int) (in.getWidth() * k)), Math.max(1, (int) (in.getHeight() * k)), alpha ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB);
        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.drawImage(in, 0, 0, out.getWidth(), out.getHeight(), null);
        g.dispose();
        return out;
    }

    private static byte[] write(BufferedImage img, boolean png) throws IOException {
        var out = new ByteArrayOutputStream();
        ImageIO.write(img, png ? "png" : "jpg", out);
        return out.toByteArray();
    }

    private static boolean starts(byte[] b, int... magic) {
        if (b.length < magic.length) return false;
        for (int i = 0; i < magic.length; i++) if ((b[i] & 0xFF) != magic[i]) return false;
        return true;
    }
}
