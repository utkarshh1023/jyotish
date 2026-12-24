package com.consultastro.consultastro_backend.booking;

import com.consultastro.consultastro_backend.common.ApiException;
import com.consultastro.consultastro_backend.common.Db;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;

@Component
@RequiredArgsConstructor
public class Coupons {

    private final Db db;

    /** Rupee discount for this price. Throws a readable message when the coupon does not apply. */
    public BigDecimal discount(String code, long serviceId, BigDecimal price) {
        Map<String, Object> c = db.one("SELECT * FROM coupons WHERE code = ? AND active = 1", code.trim().toUpperCase(Locale.ROOT)).orElseThrow(() -> ApiException.bad("This coupon code is not valid"));
        if (c.get("expiresAt") != null && Db.instant(c.get("expiresAt")).isBefore(Instant.now())) throw ApiException.bad("This coupon has expired");
        if (c.get("serviceId") != null && Db.id(c.get("serviceId")) != serviceId) throw ApiException.bad("This coupon is for a different service");
        if (price.compareTo((BigDecimal) c.get("minPurchase")) < 0) throw ApiException.bad("This coupon needs a purchase of at least ₹" + ((BigDecimal) c.get("minPurchase")).stripTrailingZeros().toPlainString());
        if (c.get("usageLimit") != null && Db.id(c.get("usedCount")) >= Db.id(c.get("usageLimit"))) throw ApiException.bad("This coupon has been fully used");
        BigDecimal amount = (BigDecimal) c.get("amount");
        BigDecimal off = "PERCENT".equals(c.get("kind")) ? price.multiply(amount).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP) : amount;
        return off.min(price);
    }

    void use(String code) {
        if (db.update("UPDATE coupons SET used_count = used_count + 1 WHERE code = ? AND (usage_limit IS NULL OR used_count < usage_limit)", code) == 0) throw ApiException.bad("This coupon has been fully used");
    }

    void giveBack(String code) {
        if (code != null) db.update("UPDATE coupons SET used_count = GREATEST(used_count - 1, 0) WHERE code = ?", code);
    }
}
