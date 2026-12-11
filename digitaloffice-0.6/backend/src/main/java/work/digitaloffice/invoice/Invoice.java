package work.digitaloffice.invoice;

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
@Table(name = "do_invoices")
@Getter
@Setter
public class Invoice extends BaseEntity {

    public static final String TAX_INVOICE = "TAX_INVOICE";
    public static final String CREDIT_NOTE = "CREDIT_NOTE";

    private Long businessId;
    private Long customerId;
    private String invoiceNumber;
    private String invoiceType = TAX_INVOICE;
    private Long originalInvoiceId;
    private LocalDate invoiceDate;
    private LocalDate dueDate;
    private String placeOfSupplyStateCode;
    private String supplyType;
    private String customerName;
    private String customerGstin;
    private String customerAddress;
    private BigDecimal subtotal = BigDecimal.ZERO;
    private BigDecimal discountTotal = BigDecimal.ZERO;
    private BigDecimal taxableTotal = BigDecimal.ZERO;
    private BigDecimal cgstTotal = BigDecimal.ZERO;
    private BigDecimal sgstTotal = BigDecimal.ZERO;
    private BigDecimal igstTotal = BigDecimal.ZERO;
    private BigDecimal roundOff = BigDecimal.ZERO;
    private BigDecimal grandTotal = BigDecimal.ZERO;
    private BigDecimal amountPaid = BigDecimal.ZERO;
    private String paymentStatus = "UNPAID";
    private String status = "ISSUED";
    private String notes;
    private Long createdBy;
    /** TAX_INVOICE: sum of active credit notes against this invoice. */
    private BigDecimal creditedTotal = BigDecimal.ZERO;
    /** TAX_INVOICE: NONE | PARTIAL | FULL (FULL only when every quantity has been credited). */
    private String creditStatus = "NONE";
    /** CREDIT_NOTE: idempotency key sent by the browser. */
    @com.fasterxml.jackson.annotation.JsonIgnore
    private String clientRequestId;
    /** CREDIT_NOTE: reason entered by the user. */
    private String creditReason;

    @OneToMany(mappedBy = "invoice", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("lineNo ASC")
    private List<InvoiceItem> items = new ArrayList<>();

    public void addItem(InvoiceItem item) {
        item.setInvoice(this);
        items.add(item);
    }

    /** Amount still receivable: total - paid - credited (never below zero). */
    @com.fasterxml.jackson.annotation.JsonProperty("outstanding")
    public BigDecimal getOutstanding() {
        if (!TAX_INVOICE.equals(invoiceType) || "CANCELLED".equals(status)) return BigDecimal.ZERO;
        BigDecimal o = grandTotal.subtract(amountPaid).subtract(creditedTotal == null ? BigDecimal.ZERO : creditedTotal);
        return o.signum() < 0 ? BigDecimal.ZERO : o;
    }
}
