package work.digitaloffice.purchase;

import static work.digitaloffice.common.Validation.blankToNull;
import static work.digitaloffice.common.Validation.upperOrNull;

import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.domain.Page;
import work.digitaloffice.common.PageQuery;
import work.digitaloffice.common.PageResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.PaymentReversalService;
import work.digitaloffice.invoice.InvoiceDtos.PaymentRequest;
import work.digitaloffice.purchase.PurchaseDtos.PurchaseRequest;
import work.digitaloffice.purchase.PurchaseDtos.PurchaseSummary;
import work.digitaloffice.purchase.PurchaseDtos.SupplierRequest;
import work.digitaloffice.purchase.PurchaseDtos.SupplierView;

@RestController
@RequestMapping("/api/businesses/{businessId}")
public class PurchaseController {

    private final SupplierRepository suppliers;
    private final PurchaseRepository purchases;
    private final PurchaseService service;
    private final BusinessAccessService access;
    private final PaymentReversalService reversals;

    public PurchaseController(SupplierRepository suppliers, PurchaseRepository purchases, PurchaseService service,
                              BusinessAccessService access, PaymentReversalService reversals) {
        this.suppliers = suppliers;
        this.purchases = purchases;
        this.service = service;
        this.access = access;
        this.reversals = reversals;
    }

    // ---------------- Suppliers ----------------

    @GetMapping("/suppliers")
    @Transactional(readOnly = true)
    public List<SupplierView> suppliers(@PathVariable Long businessId) {
        // Any member may see supplier names/contacts (needed to record purchases);
        // purchase totals and outstanding balances only with financial permission.
        access.require(businessId);
        boolean fin = access.canViewFinancials(businessId);
        Map<Long, BigDecimal[]> totals = new HashMap<>();
        if (fin) {
            for (Object[] row : purchases.totalsBySupplier(businessId)) {
                totals.put(((Number) row[0]).longValue(), new BigDecimal[]{toBig(row[1]), toBig(row[2])});
            }
        }
        return suppliers.findByBusinessIdOrderByNameAsc(businessId).stream().map(s -> {
            if (!fin) return new SupplierView(s, null, null);
            BigDecimal[] t = totals.getOrDefault(s.getId(), new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
            return new SupplierView(s, t[0], t[1]);
        }).toList();
    }

    @GetMapping("/suppliers/page")
    @Transactional(readOnly = true)
    public PageResult<SupplierView> suppliersPage(
            @PathVariable Long businessId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size,
            @RequestParam(required = false) String q) {

        access.require(businessId);
        boolean fin = access.canViewFinancials(businessId);

        Page<Supplier> result = suppliers.searchPage(
                businessId,
                PageQuery.search(q),
                PageQuery.of(page, size, "name:asc", "id:asc"));

        Map<Long, BigDecimal[]> totals = new HashMap<>();
        if (fin) {
            for (Object[] row : purchases.totalsBySupplier(businessId)) {
                totals.put(((Number) row[0]).longValue(),
                        new BigDecimal[]{toBig(row[1]), toBig(row[2])});
            }
        }

        List<SupplierView> content = result.getContent().stream().map(s -> {
            if (!fin) return new SupplierView(s, null, null);
            BigDecimal[] t = totals.getOrDefault(s.getId(),
                    new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
            return new SupplierView(s, t[0], t[1]);
        }).toList();

        return new PageResult<>(content, result.getNumber(), result.getSize(),
                result.getTotalElements(), result.getTotalPages());
    }

    @PostMapping("/suppliers")
    @Transactional
    public Supplier createSupplier(@PathVariable Long businessId, @Valid @RequestBody SupplierRequest req) {
        access.require(businessId);
        Supplier s = new Supplier();
        s.setBusinessId(businessId);
        apply(s, req);
        return suppliers.save(s);
    }

    @PutMapping("/suppliers/{supplierId}")
    @Transactional
    public Supplier updateSupplier(@PathVariable Long businessId, @PathVariable Long supplierId,
                                   @Valid @RequestBody SupplierRequest req) {
        access.require(businessId);
        Supplier s = suppliers.findByIdAndBusinessId(supplierId, businessId)
                .orElseThrow(() -> ApiException.notFound("Supplier"));
        apply(s, req);
        return s;
    }

    @GetMapping("/suppliers/{supplierId}/payments")
    public List<Map<String, Object>> supplierPayments(@PathVariable Long businessId, @PathVariable Long supplierId) {
        access.requireFinancials(businessId);
        return service.payments(businessId, supplierId);
    }

    // ---------------- Purchases ----------------
    // Purchase registers, bills and supplier payments are financial data (cost prices, payables).

    @GetMapping("/purchases")
    @Transactional(readOnly = true)
    public List<PurchaseSummary> list(@PathVariable Long businessId, @RequestParam(required = false) Long supplierId) {
        access.requireFinancials(businessId);
        Map<Long, String> names = suppliers.findByBusinessIdOrderByNameAsc(businessId).stream()
                .collect(Collectors.toMap(Supplier::getId, Supplier::getName, (a, b) -> a));
        return service.list(businessId, supplierId).stream().map(p -> new PurchaseSummary(p.getId(), p.getSupplierId(),
                names.getOrDefault(p.getSupplierId(), "?"), p.getSupplierInvoiceNumber(), p.getPurchaseDate(),
                p.getTaxableTotal(), p.getTaxTotal(), p.getGrandTotal(), p.getAmountPaid(), p.getPaymentStatus(),
                p.getStatus())).toList();
    }

    @GetMapping("/purchases/page")
    @Transactional(readOnly = true)
    public PageResult<PurchaseSummary> purchasesPage(
            @PathVariable Long businessId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Long supplierId) {

        access.requireFinancials(businessId);

        Page<Purchase> result = purchases.searchPage(
                businessId,
                supplierId,
                PageQuery.search(q),
                PageQuery.of(page, size, "purchaseDate:desc", "id:desc"));

        List<Long> supplierIds = result.getContent().stream()
                .map(Purchase::getSupplierId).distinct().toList();

        Map<Long, String> names = suppliers.findAllById(supplierIds).stream()
                .collect(Collectors.toMap(Supplier::getId, Supplier::getName, (a, b) -> a));

        List<PurchaseSummary> content = result.getContent().stream().map(p ->
                new PurchaseSummary(p.getId(), p.getSupplierId(),
                        names.getOrDefault(p.getSupplierId(), "?"),
                        p.getSupplierInvoiceNumber(), p.getPurchaseDate(),
                        p.getTaxableTotal(), p.getTaxTotal(), p.getGrandTotal(),
                        p.getAmountPaid(), p.getPaymentStatus(), p.getStatus())
        ).toList();

        return new PageResult<>(content, result.getNumber(), result.getSize(),
                result.getTotalElements(), result.getTotalPages());
    }

    @PostMapping("/purchases")
    public Purchase create(@PathVariable Long businessId, @Valid @RequestBody PurchaseRequest req) {
        return service.create(businessId, req);
    }

    @GetMapping("/purchases/{id}")
    public Purchase get(@PathVariable Long businessId, @PathVariable Long id) {
        return service.get(businessId, id);
    }

    @PostMapping("/purchases/{id}/payments")
    public Purchase pay(@PathVariable Long businessId, @PathVariable Long id, @Valid @RequestBody PaymentRequest req) {
        return service.recordPayment(businessId, id, req);
    }

    /** Payments recorded on this purchase, including reversed ones. */
    @GetMapping("/purchases/{id}/payments")
    public List<Map<String, Object>> purchasePayments(@PathVariable Long businessId, @PathVariable Long id) {
        service.get(businessId, id); // financial permission + purchase belongs to the business
        return reversals.list("do_supplier_payments", "purchase_id", id);
    }

    /** OWNER/ADMIN (with financial access): reverse a wrongly recorded supplier payment. */
    @PostMapping("/purchases/{id}/payments/{paymentId}/reverse")
    public Purchase reversePayment(@PathVariable Long businessId, @PathVariable Long id, @PathVariable Long paymentId,
                                   @Valid @RequestBody PaymentReversalService.ReverseRequest req) {
        reversals.reverseSupplierPayment(businessId, id, paymentId, req.reason());
        return service.get(businessId, id);
    }

    public record CancelRequest(@jakarta.validation.constraints.Size(max = 500) String overrideReason) {}

    /** Optional body {overrideReason}: owner only, needed when cancelling would make stock negative. */
    @PostMapping("/purchases/{id}/cancel")
    public Purchase cancel(@PathVariable Long businessId, @PathVariable Long id,
                           @Valid @RequestBody(required = false) CancelRequest req) {
        return service.cancel(businessId, id, req != null ? req.overrideReason() : null);
    }

    private static void apply(Supplier s, SupplierRequest r) {
        String gstin = upperOrNull(r.gstin());
        String state = blankToNull(r.stateCode());
        if (gstin != null && state == null) state = gstin.substring(0, 2);
        s.setName(r.name().trim());
        s.setGstin(gstin);
        s.setPhone(blankToNull(r.phone()));
        s.setEmail(blankToNull(r.email()));
        s.setAddress(blankToNull(r.address()));
        s.setStateCode(state);
    }

    private static BigDecimal toBig(Object o) {
        return o instanceof BigDecimal b ? b : new BigDecimal(String.valueOf(o));
    }
}
