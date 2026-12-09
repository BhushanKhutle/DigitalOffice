package work.digitaloffice.inventory;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.AuditService;

@Service
public class StockService {

    public static final String OPENING = "OPENING";
    public static final String IN = "IN";
    public static final String OUT = "OUT";
    public static final String ADJUSTMENT = "ADJUSTMENT";

    private final StockMovementRepository movements;
    private final AuditService audit;

    public StockService(StockMovementRepository movements, AuditService audit) {
        this.movements = movements;
        this.audit = audit;
    }

    /**
     * Records a stock movement. For OPENING/IN/OUT the quantity must be positive and the sign is derived
     * from the type. ADJUSTMENT takes a signed quantity (e.g. -2 for damaged goods).
     */
    @Transactional
    public StockMovement record(Long businessId, Long productId, String type, BigDecimal quantity, LocalDate date,
                                String note, String refType, Long refId, Long userId) {
        if (quantity == null || quantity.signum() == 0) {
            throw ApiException.badRequest("Quantity must not be zero");
        }
        BigDecimal signed = switch (type) {
            case OPENING, IN -> requirePositive(quantity);
            case OUT -> requirePositive(quantity).negate();
            case ADJUSTMENT -> quantity;
            default -> throw ApiException.badRequest("Unknown movement type: " + type);
        };
        StockMovement m = new StockMovement();
        m.setBusinessId(businessId);
        m.setProductId(productId);
        m.setMovementType(type);
        m.setQuantity(signed);
        m.setMovementDate(date != null ? date : LocalDate.now());
        m.setNote(note);
        m.setReferenceType(refType != null ? refType : "MANUAL");
        m.setReferenceId(refId);
        m.setCreatedBy(userId);
        m = movements.save(m);
        audit.log(businessId, userId, "STOCK_MOVEMENT", m.getId(), type,
                Map.of("productId", productId, "quantity", signed));
        return m;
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
}
