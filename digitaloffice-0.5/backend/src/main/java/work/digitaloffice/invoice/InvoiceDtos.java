package work.digitaloffice.invoice;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import work.digitaloffice.common.Validation;

public final class InvoiceDtos {

    private InvoiceDtos() {}

    public record ItemRequest(
            Long productId,
            @NotBlank @Size(max = 500) String description,
            @Pattern(regexp = "^$|^[0-9]{4,8}$", message = "HSN/SAC must be 4-8 digits") String hsnSac,
            @NotNull @DecimalMin(value = "0", inclusive = false) BigDecimal quantity,
            @Size(max = 20) String unit,
            @NotNull @DecimalMin("0") BigDecimal unitPrice,
            @DecimalMin("0") BigDecimal discount,
            @NotNull @DecimalMin("0") @DecimalMax("100") BigDecimal taxRate,
            @DecimalMin(value = "0", message = "Discount % cannot be negative")
            @DecimalMax(value = "100", message = "Discount % cannot exceed 100") BigDecimal discountPercent) {

        /** Rupee discount used for tax: from discountPercent when given, otherwise the rupee discount (older clients). */
        public BigDecimal effectiveDiscount() {
            if (discountPercent != null) {
                return GstCalculator.percentDiscount(quantity, unitPrice, discountPercent);
            }
            return discount;
        }
    }

    public record InvoiceRequest(
            Long customerId,
            @Size(max = 200) String customerName,
            @Pattern(regexp = Validation.GSTIN_OR_EMPTY, message = "Invalid GSTIN format") String customerGstin,
            @Size(max = 1000) String customerAddress,
            @Pattern(regexp = Validation.STATE_CODE_OR_EMPTY, message = "Invalid state") String placeOfSupplyStateCode,
            LocalDate invoiceDate,
            LocalDate dueDate,
            @Size(max = 2000) String notes,
            @NotEmpty @Size(max = 200) List<@Valid ItemRequest> items) {}

    public record PaymentRequest(
            @NotNull @DecimalMin(value = "0", inclusive = false) BigDecimal amount,
            LocalDate paidOn,
            @NotBlank @Pattern(regexp = "CASH|UPI|CARD|BANK|CHEQUE|OTHER") String mode,
            @Size(max = 100) String reference) {}

    public record InvoiceSummary(Long id, String invoiceNumber, String invoiceType, LocalDate invoiceDate,
                                 String customerName, BigDecimal grandTotal, BigDecimal amountPaid,
                                 String paymentStatus, String status) {
        public static InvoiceSummary from(Invoice i) {
            return new InvoiceSummary(i.getId(), i.getInvoiceNumber(), i.getInvoiceType(), i.getInvoiceDate(),
                    i.getCustomerName(), i.getGrandTotal(), i.getAmountPaid(), i.getPaymentStatus(), i.getStatus());
        }
    }
}
