package work.digitaloffice.quotation;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import work.digitaloffice.common.Validation;
import work.digitaloffice.invoice.InvoiceDtos.ItemRequest;

public final class QuotationDtos {

    private QuotationDtos() {}

    public record QuotationRequest(
            Long customerId,
            @Size(max = 200) String customerName,
            @Pattern(regexp = Validation.GSTIN_OR_EMPTY, message = "Invalid GSTIN format") String customerGstin,
            @Size(max = 1000) String customerAddress,
            @Pattern(regexp = Validation.STATE_CODE_OR_EMPTY, message = "Invalid state") String placeOfSupplyStateCode,
            LocalDate quotationDate,
            LocalDate validUntil,
            @Size(max = 2000) String notes,
            @NotEmpty @Size(max = 200) List<@Valid ItemRequest> items) {}

    public record StatusRequest(@NotBlank @Pattern(regexp = "DRAFT|SENT|ACCEPTED|REJECTED") String status) {}

    public record QuotationSummary(Long id, String quotationNumber, LocalDate quotationDate, LocalDate validUntil,
                                   String customerName, BigDecimal grandTotal, String status, Long convertedInvoiceId) {
        public static QuotationSummary from(Quotation q) {
            return new QuotationSummary(q.getId(), q.getQuotationNumber(), q.getQuotationDate(), q.getValidUntil(),
                    q.getCustomerName(), q.getGrandTotal(), q.getStatus(), q.getConvertedInvoiceId());
        }
    }

    public record ConvertResponse(Long invoiceId, String invoiceNumber) {}
}
