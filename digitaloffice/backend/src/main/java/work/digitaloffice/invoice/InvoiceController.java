package work.digitaloffice.invoice;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.invoice.InvoiceDtos.InvoiceRequest;
import work.digitaloffice.invoice.InvoiceDtos.InvoiceSummary;
import work.digitaloffice.invoice.InvoiceDtos.PaymentRequest;

@RestController
@RequestMapping("/api/businesses/{businessId}/invoices")
public class InvoiceController {

    private final InvoiceService service;

    public InvoiceController(InvoiceService service) {
        this.service = service;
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

    @PostMapping("/{invoiceId}/credit-note")
    public Invoice creditNote(@PathVariable Long businessId, @PathVariable Long invoiceId) {
        return service.createCreditNote(businessId, invoiceId);
    }
}
