package work.digitaloffice.quotation;
import org.springframework.data.domain.Page;
import org.springframework.web.bind.annotation.RequestParam;
import work.digitaloffice.common.PageQuery;
import work.digitaloffice.common.PageResult;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.invoice.Invoice;
import work.digitaloffice.quotation.QuotationDtos.ConvertResponse;
import work.digitaloffice.quotation.QuotationDtos.QuotationRequest;
import work.digitaloffice.quotation.QuotationDtos.QuotationSummary;
import work.digitaloffice.quotation.QuotationDtos.StatusRequest;

@RestController
@RequestMapping("/api/businesses/{businessId}/quotations")
public class QuotationController {

    private final QuotationService service;

    public QuotationController(QuotationService service) {
        this.service = service;
    }

    @GetMapping
    public List<QuotationSummary> list(@PathVariable Long businessId) {
        return service.list(businessId).stream().map(QuotationSummary::from).toList();
    }

    @PostMapping
    public Quotation create(@PathVariable Long businessId, @Valid @RequestBody QuotationRequest req) {
        return service.create(businessId, req);
    }

    @GetMapping("/{id}")
    public Quotation get(@PathVariable Long businessId, @PathVariable Long id) {
        return service.get(businessId, id);
    }

    @PutMapping("/{id}")
    public Quotation update(@PathVariable Long businessId, @PathVariable Long id,
                            @Valid @RequestBody QuotationRequest req) {
        return service.update(businessId, id, req);
    }

    @PostMapping("/{id}/status")
    public Quotation status(@PathVariable Long businessId, @PathVariable Long id,
                            @Valid @RequestBody StatusRequest req) {
        return service.changeStatus(businessId, id, req.status());
    }

    @PostMapping("/{id}/convert")
    public ConvertResponse convert(@PathVariable Long businessId, @PathVariable Long id) {
        Invoice inv = service.convert(businessId, id);
        return new ConvertResponse(inv.getId(), inv.getInvoiceNumber());
    }

@GetMapping("/page")
    public PageResult<QuotationSummary> page(
            @PathVariable Long businessId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size,
            @RequestParam(required = false) String q) {

        Page<Quotation> result = service.page(
                businessId,
                PageQuery.search(q),
                PageQuery.of(page, size, "quotationDate:desc", "id:desc")
        );

        return new PageResult<>(
                result.getContent().stream().map(QuotationSummary::from).toList(),
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages()
        );
    }
}
