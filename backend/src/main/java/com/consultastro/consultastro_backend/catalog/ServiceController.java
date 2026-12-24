package com.consultastro.consultastro_backend.catalog;

import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.Audit;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class ServiceController {

    private final Catalog catalog;

    public record ServiceDto(Long id, String slug, String title, String description, String details, String category, BigDecimal listPrice, BigDecimal price,
                             BigDecimal listPriceUsd, BigDecimal priceUsd, int discountPercent, Integer duration, String imageUrl,
                             String deliveryType, boolean featured, int sortOrder, boolean active, long version) {
        static ServiceDto of(ConsultationService s) {
            return new ServiceDto(s.getId(), s.getSlug(), s.getTitle(), s.getDescription(), s.getDetails(), s.getCategory(), s.getPrice(), s.discounted(s.getPrice()), s.getPriceUsd(),
                    s.discounted(s.getPriceUsd()), s.getDiscountPercent(), s.getDuration(), s.getImageUrl(), s.getDeliveryType(), s.isFeatured(), s.getSortOrder(), Boolean.TRUE.equals(s.getActive()), s.getVersion());
        }
    }

    public record ServiceInput(@NotBlank @Size(max = 190) String title, @NotBlank @Pattern(regexp = "[a-z0-9]+(-[a-z0-9]+)*", message = "Use lowercase letters, numbers and dashes") @Size(max = 120) String slug,
                               @NotBlank @Size(max = 5000) String description, @Size(max = 20000) String details, @NotBlank @Size(max = 60) String category,
                               @NotNull @DecimalMin("0") @Digits(integer = 8, fraction = 2) BigDecimal listPrice, @DecimalMin("0.50") @Digits(integer = 6, fraction = 2) BigDecimal listPriceUsd,
                               @Min(0) @Max(100) int discountPercent, @NotNull @Min(15) @Max(480) Integer duration, @Size(max = 500) String imageUrl,
                               @Pattern(regexp = "LIVE|REPORT") @NotNull String deliveryType, boolean featured, int sortOrder, boolean active, Long version) {
    }

    @GetMapping("/services")
    List<ServiceDto> all() {
        return catalog.all().stream().filter(ServiceDto::active).toList();
    }

    @GetMapping("/services/{id}")
    ServiceDto one(@PathVariable Long id) {
        return catalog.all().stream().filter(s -> s.id().equals(id) && s.active()).findFirst().orElseThrow(() -> ApiException.notFound("This service"));
    }

    @GetMapping("/admin/services")
    List<ServiceDto> adminAll() {
        return catalog.all();
    }

    @PostMapping("/admin/services")
    ServiceDto create(@Valid @RequestBody ServiceInput in) {
        return catalog.save(null, in);
    }

    @PutMapping("/admin/services/{id}")
    ServiceDto update(@PathVariable Long id, @Valid @RequestBody ServiceInput in) {
        return catalog.save(id, in);
    }

    @DeleteMapping("/admin/services/{id}")
    void delete(@PathVariable Long id) {
        catalog.delete(id);
    }

    @Service
    @RequiredArgsConstructor
    static class Catalog {
        private final ConsultationServiceRepository repo;
        private final Audit audit;

        List<ServiceDto> all() {
            return repo.findByDeletedAtIsNullOrderBySortOrderAscIdAsc().stream().map(ServiceDto::of).toList();
        }

        @Transactional
        ServiceDto save(Long id, ServiceInput in) {
            ConsultationService s = id == null ? new ConsultationService() : repo.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("This service"));
            if (id != null && in.version() != null && in.version() != s.getVersion()) throw ApiException.conflict("This service was changed elsewhere. Reload and try again.");
            ServiceDto before = id == null ? null : ServiceDto.of(s);
            s.setTitle(in.title());
            s.setSlug(in.slug());
            s.setDescription(in.description());
            s.setDetails(in.details());
            s.setCategory(in.category());
            s.setPrice(in.listPrice());
            s.setPriceUsd(in.listPriceUsd());
            s.setDiscountPercent(in.discountPercent());
            s.setDuration(in.duration());
            s.setImageUrl(in.imageUrl());
            s.setDeliveryType(in.deliveryType());
            s.setFeatured(in.featured());
            s.setSortOrder(in.sortOrder());
            s.setActive(in.active());
            ServiceDto after = ServiceDto.of(repo.saveAndFlush(s));
            audit.log(id == null ? "SERVICE_CREATED" : "SERVICE_UPDATED", "service", after.id(), before, after);
            return after;
        }

        /** Hidden rather than removed: past bookings still point at it. */
        @Transactional
        void delete(Long id) {
            ConsultationService s = repo.findByIdAndDeletedAtIsNull(id).orElseThrow(() -> ApiException.notFound("This service"));
            ServiceDto before = ServiceDto.of(s);
            s.setDeletedAt(Instant.now());
            s.setActive(false);
            s.setSlug("deleted-" + id);
            repo.save(s);
            audit.log("SERVICE_DELETED", "service", id, before, null);
        }
    }

    /** First run on an empty database: the six services the site already sold, at the prices its backend charged. */
    @Component
    @RequiredArgsConstructor
    static class Seed implements ApplicationRunner {
        private final ConsultationServiceRepository repo;

        @Override
        public void run(ApplicationArguments args) {
            if (repo.count() > 0) return;
            add("career-consultation", "Career Consultation", "Get detailed career guidance based on your horoscope.", "Career", 999, 60, true);
            add("marriage-consultation", "Marriage Consultation", "Marriage timing, compatibility and relationship guidance.", "Relationships", 1499, 60, true);
            add("business-consultation", "Business Consultation", "Business growth and financial stability guidance.", "Finance", 1999, 60, true);
            add("health-consultation", "Health Consultation", "Health related astrology consultation. This is not medical advice.", "Wellbeing", 799, 45, true);
            add("education-consultation", "Education Consultation", "Education and competitive exam guidance.", "Education", 899, 45, true);
            add("foreign-settlement", "Foreign Settlement Consultation", "Foreign travel, work visa and settlement guidance.", "Career", 2499, 60, true);
            // Closed until the owner sets a price and opens them.
            add("finance-consultation", "Finance Consultation", "How your chart describes earning, saving and risk. This is not investment advice.", "Finance", 999, 60, true);
            add("family-and-personal-life", "Family and Personal Life", "Home, parents, children and the relationships closest to you.", "Relationships", 999, 60, true);
            add("complete-kundli-analysis", "Complete Kundli Analysis", "Your whole chart read in one sitting: houses, dashas, divisional charts and the years ahead.", "Complete reading", 1999, 60, true);
            repo.findAll().stream().filter(s -> s.getSortOrder() > 5).forEach(s -> { s.setActive(false); repo.save(s); });
        }

        private void add(String slug, String title, String text, String category, int price, int minutes, boolean featured) {
            ConsultationService s = new ConsultationService();
            s.setSlug(slug);
            s.setTitle(title);
            s.setDescription(text);
            s.setCategory(category);
            s.setPrice(BigDecimal.valueOf(price));
            s.setDuration(minutes);
            s.setFeatured(featured);
            s.setSortOrder((int) repo.count());
            repo.saveAndFlush(s);
        }
    }
}
