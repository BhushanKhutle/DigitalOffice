package work.digitaloffice.quotation;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import static work.digitaloffice.common.Validation.blankToNull;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import work.digitaloffice.business.Business;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.business.BusinessRepository;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.AuditService;
import work.digitaloffice.invoice.DocumentNumberService;
import work.digitaloffice.invoice.GstCalculator;
import work.digitaloffice.invoice.Invoice;
import work.digitaloffice.invoice.InvoiceDtos.InvoiceRequest;
import work.digitaloffice.invoice.InvoiceDtos.ItemRequest;
import work.digitaloffice.invoice.InvoiceService;
import work.digitaloffice.invoice.TaxDocumentSupport;
import work.digitaloffice.quotation.QuotationDtos.QuotationRequest;
import work.digitaloffice.security.CurrentUser;

@Service
public class QuotationService {

    private static final Set<String> EDITABLE = Set.of(Quotation.DRAFT, Quotation.SENT);

    private final QuotationRepository quotations;
    private final BusinessRepository businesses;
    private final BusinessAccessService access;
    private final TaxDocumentSupport support;
    private final DocumentNumberService numbers;
    private final InvoiceService invoiceService;
    private final AuditService audit;

    public QuotationService(QuotationRepository quotations, BusinessRepository businesses,
                            BusinessAccessService access, TaxDocumentSupport support, DocumentNumberService numbers,
                            InvoiceService invoiceService, AuditService audit) {
        this.quotations = quotations;
        this.businesses = businesses;
        this.access = access;
        this.support = support;
        this.numbers = numbers;
        this.invoiceService = invoiceService;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<Quotation> list(Long businessId) {
        access.require(businessId);
        return quotations.findByBusinessIdOrderByQuotationDateDescIdDesc(businessId);
    }

    @Transactional(readOnly = true)
    public Quotation get(Long businessId, Long id) {
        access.require(businessId);
        return load(businessId, id);
    }

    @Transactional
    public Quotation create(Long businessId, QuotationRequest req) {
        access.require(businessId);
        Business business = business(businessId);
        Quotation q = new Quotation();
        q.setBusinessId(businessId);
        q.setCreatedBy(CurrentUser.id());
        q.setQuotationDate(req.quotationDate() != null ? req.quotationDate() : work.digitaloffice.common.BusinessDates.today());
        apply(business, q, req);
        q.setQuotationNumber(numbers.next(businessId, "QUOTATION", "QT", q.getQuotationDate()));
        q = quotations.save(q);
        audit.log(businessId, q.getCreatedBy(), "QUOTATION", q.getId(), "CREATE",
                Map.of("number", q.getQuotationNumber(), "grandTotal", q.getGrandTotal()));
        return q;
    }

    @Transactional
    public Quotation update(Long businessId, Long id, QuotationRequest req) {
        access.require(businessId);
        Quotation q = load(businessId, id);
        if (!EDITABLE.contains(q.getStatus())) {
            throw ApiException.badRequest("Only draft or sent quotations can be edited");
        }
        if (req.quotationDate() != null) q.setQuotationDate(req.quotationDate());
        q.getItems().clear();
        apply(business(businessId), q, req);
        audit.log(businessId, CurrentUser.id(), "QUOTATION", q.getId(), "UPDATE", Map.of("grandTotal", q.getGrandTotal()));
        return q;
    }

    @Transactional
    public Quotation changeStatus(Long businessId, Long id, String status) {
        access.require(businessId);
        Quotation q = load(businessId, id);
        if (Quotation.CONVERTED.equals(q.getStatus())) {
            throw ApiException.badRequest("Quotation is already converted to an invoice");
        }
        if (!Set.of(Quotation.DRAFT, Quotation.SENT, Quotation.ACCEPTED, Quotation.REJECTED).contains(status)) {
            throw ApiException.badRequest("Invalid status");
        }
        q.setStatus(status);
        audit.log(businessId, CurrentUser.id(), "QUOTATION", q.getId(), "STATUS", Map.of("status", status));
        return q;
    }

    /** Converts an accepted quotation into a tax invoice (stock is reduced by the invoice). */
    @Transactional
    public Invoice convert(Long businessId, Long id) {
        access.require(businessId);
        Quotation q = load(businessId, id);
        if (!Quotation.ACCEPTED.equals(q.getStatus())) {
            throw ApiException.badRequest("Mark the quotation as Accepted before converting it");
        }
        List<ItemRequest> items = q.getItems().stream().map(i -> new ItemRequest(i.getProductId(), i.getDescription(),
                i.getHsnSac(), i.getQuantity(), i.getUnit(), i.getUnitPrice(), i.getDiscount(), i.getTaxRate(),
                i.getDiscountPercent())).toList();
        Invoice inv = invoiceService.create(businessId, new InvoiceRequest(q.getCustomerId(), q.getCustomerName(),
                q.getCustomerGstin(), q.getCustomerAddress(), q.getPlaceOfSupplyStateCode(),
                work.digitaloffice.common.BusinessDates.today(), null,
                "Against quotation " + q.getQuotationNumber() + (q.getNotes() != null ? "\n" + q.getNotes() : ""),
                items));
        q.setStatus(Quotation.CONVERTED);
        q.setConvertedInvoiceId(inv.getId());
        audit.log(businessId, CurrentUser.id(), "QUOTATION", q.getId(), "CONVERT", Map.of("invoice", inv.getInvoiceNumber()));
        return inv;
    }

    private void apply(Business business, Quotation q, QuotationRequest req) {
        support.requireStateConfigured(business);
        TaxDocumentSupport.Party party = support.resolveCustomer(business, req.customerId(), req.customerName(),
                req.customerGstin(), req.customerAddress(), req.placeOfSupplyStateCode());
        q.setCustomerId(party.customer() != null ? party.customer().getId() : null);
        q.setCustomerName(party.name());
        q.setCustomerGstin(party.gstin());
        q.setCustomerAddress(party.address());
        q.setPlaceOfSupplyStateCode(party.placeOfSupply());
        q.setSupplyType(party.intraState() ? "INTRA" : "INTER");
        q.setValidUntil(req.validUntil());
        q.setNotes(blankToNull(req.notes()));

        List<TaxDocumentSupport.CalculatedLine> lines = support.calculate(business.getId(), req.items(), party.intraState());
        int no = 1;
        for (TaxDocumentSupport.CalculatedLine l : lines) {
            ItemRequest it = l.request();
            GstCalculator.LineResult r = l.result();
            QuotationItem item = new QuotationItem();
            item.setProductId(it.productId());
            item.setLineNo(no++);
            item.setDescription(it.description().trim());
            item.setHsnSac(blankToNull(it.hsnSac()));
            item.setQuantity(it.quantity());
            item.setUnit(blankToNull(it.unit()));
            item.setUnitPrice(it.unitPrice());
            item.setDiscount(r.discount());
            item.setDiscountPercent(it.discountPercent());
            item.setTaxableValue(r.taxable());
            item.setTaxRate(it.taxRate());
            item.setCgstAmount(r.cgst());
            item.setSgstAmount(r.sgst());
            item.setIgstAmount(r.igst());
            item.setLineTotal(r.total());
            q.addItem(item);
        }
        GstCalculator.Totals t = TaxDocumentSupport.totals(lines);
        q.setSubtotal(t.subtotal());
        q.setDiscountTotal(t.discount());
        q.setTaxableTotal(t.taxable());
        q.setCgstTotal(t.cgst());
        q.setSgstTotal(t.sgst());
        q.setIgstTotal(t.igst());
        q.setTaxTotal(t.cgst().add(t.sgst()).add(t.igst()));
        q.setRoundOff(t.roundOff());
        q.setGrandTotal(t.grandTotal());
    }

    private Business business(Long businessId) {
        return businesses.findById(businessId).orElseThrow(() -> ApiException.notFound("Business"));
    }

    private Quotation load(Long businessId, Long id) {
        return quotations.findWithItemsByIdAndBusinessId(id, businessId)
                .orElseThrow(() -> ApiException.notFound("Quotation"));
    }

@Transactional(readOnly = true)
    public Page<Quotation> page(Long businessId, String q, Pageable pageable) {
        access.require(businessId);
        return quotations.searchPage(businessId, q, pageable);
    }
}
