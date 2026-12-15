package work.digitaloffice.invoice;
import org.springframework.data.domain.Page;
import org.springframework.web.bind.annotation.RequestParam;
import work.digitaloffice.common.PageQuery;
import work.digitaloffice.common.PageResult;

import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import work.digitaloffice.common.PaymentReversalService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.invoice.InvoiceDtos.CreditNoteRequest;
import work.digitaloffice.invoice.InvoiceDtos.CreditableLine;
import work.digitaloffice.invoice.InvoiceDtos.InvoiceRequest;
import work.digitaloffice.invoice.InvoiceDtos.InvoiceSummary;
import work.digitaloffice.invoice.InvoiceDtos.PaymentRequest;

@RestController
@RequestMapping("/api/businesses/{businessId}/invoices")
public class InvoiceController {

    private final InvoiceService service;
    private final PaymentReversalService reversals;

    public InvoiceController(InvoiceService service, PaymentReversalService reversals) {
        this.service = service;
        this.reversals = reversals;
    }

    /** Payments recorded on this invoice, including reversed ones. */
    @GetMapping("/{invoiceId}/payments")
    public List<Map<String, Object>> payments(@PathVariable Long businessId, @PathVariable Long invoiceId) {
        service.get(businessId, invoiceId); // membership + invoice belongs to the business
        return reversals.list("do_invoice_payments", "invoice_id", invoiceId);
    }

    /** OWNER/ADMIN: reverse a wrongly recorded payment (kept in history, totals recalculated). */
    @PostMapping("/{invoiceId}/payments/{paymentId}/reverse")
    public Invoice reversePayment(@PathVariable Long businessId, @PathVariable Long invoiceId, @PathVariable Long paymentId,
                                  @Valid @RequestBody PaymentReversalService.ReverseRequest req) {
        reversals.reverseInvoicePayment(businessId, invoiceId, paymentId, req.reason());
        return service.get(businessId, invoiceId);
    }

    @GetMapping
    public List<InvoiceSummary> list(@PathVariable Long businessId) {
        return service.list(businessId).stream().map(InvoiceSummary::from).toList();
    }

    @PostMapping
    public Invoice create(@PathVariable Long businessId, @Valid @RequestBody InvoiceRequest req) {
        return service.create(businessId, req);
    }

    @GetMapping("/{invoiceId}")
    public Invoice get(@PathVariable Long businessId, @PathVariable Long invoiceId) {
        return service.get(businessId, invoiceId);
    }

    @PostMapping("/{invoiceId}/payments")
    public Invoice pay(@PathVariable Long businessId, @PathVariable Long invoiceId,
                       @Valid @RequestBody PaymentRequest req) {
        return service.recordPayment(businessId, invoiceId, req);
    }

    @PostMapping("/{invoiceId}/cancel")
    public Invoice cancel(@PathVariable Long businessId, @PathVariable Long invoiceId) {
        return service.cancel(businessId, invoiceId);
    }

    /** Lines and quantities still creditable (for the credit-note dialog). */
    @GetMapping("/{invoiceId}/creditable")
    public List<CreditableLine> creditable(@PathVariable Long businessId, @PathVariable Long invoiceId) {
        return service.creditable(businessId, invoiceId);
    }

    /**
     * Partial or full credit note. A request without a body keeps the 0.5.0 behaviour (credit everything
     * not yet credited), so older clients keep working.
     */
    @PostMapping("/{invoiceId}/credit-note")
    public Invoice creditNote(@PathVariable Long businessId, @PathVariable Long invoiceId,
                              @Valid @RequestBody(required = false) CreditNoteRequest req) {
        return service.createCreditNote(businessId, invoiceId,
                req != null ? req : new CreditNoteRequest(null, null, null, false));
    }

    /** Credit notes issued against this invoice. */
    @GetMapping("/{invoiceId}/credit-notes")
    public List<InvoiceSummary> creditNotes(@PathVariable Long businessId, @PathVariable Long invoiceId) {
        return service.creditNotesOf(businessId, invoiceId).stream().map(InvoiceSummary::from).toList();
    }

@GetMapping("/page")
    public PageResult<InvoiceSummary> page(
            @PathVariable Long businessId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size,
            @RequestParam(required = false) String q) {

        Page<Invoice> result = service.page(
                businessId,
                PageQuery.search(q),
                PageQuery.of(page, size, "invoiceDate:desc", "id:desc")
        );

        return new PageResult<>(
                result.getContent().stream().map(InvoiceSummary::from).toList(),
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages()
        );
    }
}
