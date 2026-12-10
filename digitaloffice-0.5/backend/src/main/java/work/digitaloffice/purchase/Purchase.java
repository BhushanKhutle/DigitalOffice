package work.digitaloffice.purchase;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Entity;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import work.digitaloffice.common.BaseEntity;

@Entity
@Table(name = "do_purchases")
@Getter
@Setter
public class Purchase extends BaseEntity {

    private Long businessId;
    private Long supplierId;
    private String supplierInvoiceNumber;
    private LocalDate purchaseDate;
    private BigDecimal taxableTotal = BigDecimal.ZERO;
    private BigDecimal cgstTotal = BigDecimal.ZERO;
    private BigDecimal sgstTotal = BigDecimal.ZERO;
    private BigDecimal igstTotal = BigDecimal.ZERO;
    private BigDecimal taxTotal = BigDecimal.ZERO;
    private BigDecimal grandTotal = BigDecimal.ZERO;
    private BigDecimal amountPaid = BigDecimal.ZERO;
    private String paymentStatus = "UNPAID";
    private String status = "RECORDED";
    private String notes;
    private Long createdBy;

    @OneToMany(mappedBy = "purchase", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    private List<PurchaseItem> items = new ArrayList<>();

    public void addItem(PurchaseItem item) {
        item.setPurchase(this);
        items.add(item);
    }
}
