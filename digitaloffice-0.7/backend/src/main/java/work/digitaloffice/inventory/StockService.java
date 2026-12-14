package work.digitaloffice.inventory;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.business.BusinessUser;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.AuditService;
import work.digitaloffice.common.BusinessDates;
import work.digitaloffice.common.Validation;

/**
 * Stock ledger. Every change is a movement row; the balance is the sum of movements.
 *
 * Negative-stock rule: a movement that would take a product's balance below zero is refused.
 * Only the OWNER can override, and only with a reason; the reason is stored on the movement and in the audit log.
 * The product row is locked while checking, so two parallel movements cannot both pass the check.
 */
@Service
public class StockService {

    public static final String OPENING = "OPENING";
    public static final String IN = "IN";
    public static final String OUT = "OUT";
    public static final String ADJUSTMENT = "ADJUSTMENT";

    private final StockMovementRepository movements;
    private final AuditService audit;
    private final JdbcTemplate jdbc;
    private final BusinessAccessService access;

    public StockService(StockMovementRepository movements, AuditService audit, JdbcTemplate jdbc,
                        BusinessAccessService access) {
        this.movements = movements;
        this.audit = audit;
        this.jdbc = jdbc;
        this.access = access;
    }

    /** Movement without override (the normal case). */
    @Transactional
    public StockMovement record(Long businessId, Long productId, String type, BigDecimal quantity, LocalDate date,
                                String note, String refType, Long refId, Long userId) {
        return record(businessId, productId, type, quantity, date, note, refType, refId, userId, null);
    }

    /**
     * Records a stock movement. For OPENING/IN/OUT the quantity must be positive and the sign is derived
     * from the type. ADJUSTMENT takes a signed quantity (e.g. -2 for damaged goods).
     *
     * @param overrideReason non-blank = owner override allowing the balance to go below zero
     */
    @Transactional
    public StockMovement record(Long businessId, Long productId, String type, BigDecimal quantity, LocalDate date,
                                String note, String refType, Long refId, Long userId, String overrideReason) {
        if (quantity == null || quantity.signum() == 0) {
            throw ApiException.badRequest("Quantity must not be zero");
        }
        BigDecimal signed = switch (type) {
            case OPENING, IN -> requirePositive(quantity);
            case OUT -> requirePositive(quantity).negate();
            case ADJUSTMENT -> quantity;
            default -> throw ApiException.badRequest("Unknown movement type: " + type);
        };
        String reason = Validation.blankToNull(overrideReason);

        BigDecimal before = null;
        boolean overridden = false;
        if (signed.signum() < 0) {
            // lock the product row, then compute the balance inside the lock
            jdbc.queryForList("SELECT id FROM do_products WHERE id = ? AND business_id = ? FOR UPDATE",
                    Long.class, productId, businessId);
            before = balance(businessId, productId);
            BigDecimal after = before.add(signed);
            if (after.signum() < 0) {
                if (reason == null) {
                    throw ApiException.conflict("Not enough stock: available " + plain(before) + ", this would make it "
                            + plain(after) + ". The owner can override with a reason.");
                }
                access.requireRole(businessId, BusinessUser.OWNER); // only owners may push stock below zero
                overridden = true;
            }
        }

        StockMovement m = new StockMovement();
        m.setBusinessId(businessId);
        m.setProductId(productId);
        m.setMovementType(type);
        m.setQuantity(signed);
        m.setMovementDate(date != null ? date : BusinessDates.today());
        m.setNote(note);
        m.setReferenceType(refType != null ? refType : "MANUAL");
        m.setReferenceId(refId);
        m.setCreatedBy(userId);
        if (overridden) m.setOverrideReason(reason);
        m = movements.save(m);

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("productId", productId);
        details.put("quantity", signed);
        if (overridden) {
            details.put("negativeStockOverride", true);
            details.put("reason", reason);
            details.put("balanceBefore", before);
        }
        audit.log(businessId, userId, "STOCK_MOVEMENT", m.getId(), overridden ? type + "_OVERRIDE" : type, details);
        return m;
    }

    @Transactional(readOnly = true)
    public BigDecimal balance(Long businessId, Long productId) {
        BigDecimal b = jdbc.queryForObject(
                "SELECT COALESCE(SUM(quantity), 0) FROM do_stock_movements WHERE business_id = ? AND product_id = ?",
                BigDecimal.class, businessId, productId);
        return b == null ? BigDecimal.ZERO : b;
    }

    @Transactional(readOnly = true)
    public Map<Long, BigDecimal> balances(Long businessId) {
        Map<Long, BigDecimal> out = new HashMap<>();
        for (Object[] row : movements.balancesByProduct(businessId)) {
            Object qty = row[1];
            out.put(((Number) row[0]).longValue(),
                    qty instanceof BigDecimal b ? b : new BigDecimal(String.valueOf(qty)));
        }
        return out;
    }

    private static BigDecimal requirePositive(BigDecimal q) {
        if (q.signum() < 0) {
            throw ApiException.badRequest("Quantity must be positive for this movement type");
        }
        return q;
    }

    private static String plain(BigDecimal v) {
        return v.signum() == 0 ? "0" : v.stripTrailingZeros().toPlainString();
    }
}
