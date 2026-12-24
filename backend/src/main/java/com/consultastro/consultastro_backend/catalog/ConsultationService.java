package com.consultastro.consultastro_backend.catalog;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;

@Entity
@Table(name = "services")
@Getter
@Setter
public class ConsultationService {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String slug;
    private String title;
    private String description;
    /** What the session covers, shown on the service's own page. */
    private String details;
    private String category = "Consultation";
    private BigDecimal price;
    private BigDecimal priceUsd;
    private int discountPercent;
    private Integer duration;
    private String imageUrl;
    /** LIVE needs a time slot; REPORT is delivered in writing. */
    private String deliveryType = "LIVE";
    private boolean featured;
    private int sortOrder;
    private Boolean active = true;
    private Instant deletedAt;
    @Column(updatable = false)
    private Instant createdAt = Instant.now();
    @Version
    private long version;

    public BigDecimal discounted(BigDecimal list) {
        return list == null ? null : list.multiply(BigDecimal.valueOf(100 - discountPercent)).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
    }
}
