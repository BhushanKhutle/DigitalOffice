package work.digitaloffice.inventory;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import lombok.Getter;
import lombok.Setter;

/** Immutable stock transaction. quantity is signed (+ inward, - outward). */
@Entity
@Table(name = "do_stock_movements")
@Getter
@Setter
public class StockMovement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long businessId;
    private Long productId;
    private Long warehouseId;
    private String movementType;
    private BigDecimal quantity;
    private String referenceType;
    private Long referenceId;
    private String note;
    private LocalDate movementDate;
    private Long createdBy;
    /** Set only when the owner allowed this movement to take stock below zero. */
    private String overrideReason;

    @Column(nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @PrePersist
    void onCreate() {
        createdAt = OffsetDateTime.now();
    }
}
