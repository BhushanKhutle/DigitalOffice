package work.digitaloffice.pos;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.invoice.Invoice;
import work.digitaloffice.invoice.InvoiceController;
import work.digitaloffice.invoice.InvoiceDtos.InvoiceRequest;
import work.digitaloffice.invoice.InvoiceDtos.PaymentRequest;
import work.digitaloffice.invoice.InvoiceService;
import work.digitaloffice.security.CurrentUser;

/** POS orchestration: invoice, stock-out and all tender records commit or roll back together. */
@RestController
@RequestMapping("/api/businesses/{businessId}/pos")
public class PosCheckoutController {
    public record Tender(@NotNull @DecimalMin(value = "0", inclusive = false) BigDecimal amount,
                         @NotBlank @Pattern(regexp = "CASH|UPI|CARD") String mode,
                         @Size(max = 100) String reference) {}
    public record CheckoutRequest(@NotBlank @Size(max = 64) @Pattern(regexp = "^[A-Za-z0-9-]{8,64}$") String requestKey,
                                  @NotNull Long shiftId,
                                  @Valid @NotNull InvoiceRequest invoice,
                                  @NotEmpty @Size(max = 3) List<@Valid Tender> tenders) {}
    public record CheckoutResponse(Long invoiceId, String invoiceNumber, BigDecimal grandTotal,
                                   BigDecimal amountPaid, BigDecimal changeDue, String paymentStatus,
                                   boolean replayed) {}

    private final JdbcTemplate jdbc;
    private final InvoiceService invoices;
    private final BusinessAccessService access;

    public PosCheckoutController(JdbcTemplate jdbc, InvoiceService invoices, BusinessAccessService access) {
        this.jdbc = jdbc;
        this.invoices = invoices;
        this.access = access;
    }

    @PostMapping("/checkout")
    @Transactional
    public CheckoutResponse checkout(@PathVariable Long businessId, @Valid @RequestBody CheckoutRequest req) {
        // Serialize retries with the same idempotency key before checking the ledger.
        access.require(businessId);
        jdbc.query("SELECT pg_advisory_xact_lock(hashtextextended(?, 0))", rs -> null,
                businessId + ":" + req.requestKey());
        List<Map<String, Object>> prior = jdbc.queryForList(
                "SELECT i.id, i.invoice_number, i.grand_total, i.amount_paid, i.payment_status " +
                "FROM do_pos_checkouts c JOIN do_invoices i ON i.id=c.invoice_id " +
                "WHERE c.business_id=? AND c.request_key=?", businessId, req.requestKey());
        if (!prior.isEmpty()) {
            Map<String,Object> p = prior.get(0);
            return new CheckoutResponse(((Number)p.get("id")).longValue(), (String)p.get("invoice_number"),
                    (BigDecimal)p.get("grand_total"), (BigDecimal)p.get("amount_paid"), BigDecimal.ZERO,
                    (String)p.get("payment_status"), true);
        }

        List<Map<String,Object>> shift = jdbc.queryForList(
                "SELECT id, opened_by FROM do_pos_shifts WHERE id=? AND business_id=? AND status='OPEN' FOR UPDATE",
                req.shiftId(), businessId);
        if (shift.isEmpty()) throw ApiException.conflict("Open the cashier shift before checkout");
        var member = access.require(businessId);
        long cashier = ((Number) shift.get(0).get("opened_by")).longValue();
        if (cashier != CurrentUser.id() && !("OWNER".equals(member.getRole()) || "ADMIN".equals(member.getRole()))) {
            throw ApiException.forbidden("Only the cashier who opened this shift or a manager can checkout");
        }

        // InvoiceService.create performs authoritative GST calculation and stock validation/deduction.
        Invoice invoice = invoices.create(businessId, req.invoice());
        BigDecimal tenderTotal = req.tenders().stream().map(Tender::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal nonCashTotal = req.tenders().stream().filter(t -> !"CASH".equals(t.mode()))
                .map(Tender::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal cashTender = req.tenders().stream().filter(t -> "CASH".equals(t.mode()))
                .map(Tender::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal requiredCash = invoice.getGrandTotal().subtract(nonCashTotal);
        if (requiredCash.signum() < 0) {
            throw ApiException.badRequest("UPI/Card amount cannot exceed the invoice total; adjust the split amounts");
        }
        if (tenderTotal.compareTo(invoice.getGrandTotal()) < 0 || cashTender.compareTo(requiredCash) < 0) {
            throw ApiException.badRequest("Payment amount is less than invoice total " + invoice.getGrandTotal());
        }
        BigDecimal change = cashTender.subtract(requiredCash);
        // Record exact amounts applied to the invoice. Cash over-tender is returned as change, never revenue.
        for (Tender t : req.tenders()) {
            BigDecimal amount = "CASH".equals(t.mode()) ? requiredCash : t.amount();
            if (amount.signum() <= 0) continue;
            invoices.recordPayment(businessId, invoice.getId(), new PaymentRequest(amount, LocalDate.now(),
                    t.mode(), t.reference()));
            if ("CASH".equals(t.mode())) requiredCash = BigDecimal.ZERO;
        }
        Invoice saved = invoices.get(businessId, invoice.getId());
        jdbc.update("INSERT INTO do_pos_checkouts(business_id,request_key,invoice_id,created_by) VALUES(?,?,?,?)",
                businessId, req.requestKey(), saved.getId(), CurrentUser.id());
        return new CheckoutResponse(saved.getId(), saved.getInvoiceNumber(), saved.getGrandTotal(),
                saved.getAmountPaid(), change.max(BigDecimal.ZERO), saved.getPaymentStatus(), false);
    }
}

