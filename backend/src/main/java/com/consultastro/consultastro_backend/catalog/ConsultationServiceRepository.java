package com.consultastro.consultastro_backend.catalog;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ConsultationServiceRepository extends JpaRepository<ConsultationService, Long> {
    List<ConsultationService> findByDeletedAtIsNullOrderBySortOrderAscIdAsc();

    Optional<ConsultationService> findByIdAndDeletedAtIsNull(Long id);
}
