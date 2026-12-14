package work.digitaloffice.purchase;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import work.digitaloffice.common.Validation;
import work.digitaloffice.invoice.InvoiceDtos.ItemRequest;

public final class PurchaseDtos {

    private PurchaseDtos() {}

    public record SupplierRequest(
            @NotBlank @Size(max = 200) String name,
            @Pattern(regexp = Validation.GSTIN_OR_EMPTY, message = "Invalid GSTIN format") String gstin,
            @Size(max = 20) String phone,
            @Email @Size(max = 320) String email,
            @Size(max = 1000) String address,
            @Pattern(regexp = Validation.STATE_CODE_OR_EMPTY, message = "Invalid state") String stateCode) {}

    public record SupplierView(Supplier supplier, BigDecimal totalPurchases, BigDecimal outstanding) {}

    public record PurchaseRequest(
            @NotNull Long supplierId,
            @Size(max = 50) String supplierInvoiceNumber,
            LocalDate purchaseDate,
            @Size(max = 2000) String notes,
            @NotEmpty @Size(max = 200) List<@Valid ItemRequest> items) {}

    public record PurchaseSummary(Long id, Long supplierId, String supplierName, String supplierInvoiceNumber,
                                  LocalDate purchaseDate, BigDecimal taxableTotal, BigDecimal taxTotal,
                                  BigDecimal grandTotal, BigDecimal amountPaid, String paymentStatus, String status) {}
}
