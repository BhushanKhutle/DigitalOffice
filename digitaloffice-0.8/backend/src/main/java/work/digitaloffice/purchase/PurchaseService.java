package work.digitaloffice.purchase;

import static work.digitaloffice.common.Validation.blankToNull;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import work.digitaloffice.business.Business;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.business.BusinessRepository;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.AuditService;
import work.digitaloffice.common.BusinessDates;
import work.digitaloffice.inventory.Product;
import work.digitaloffice.inventory.ProductRepository;
import work.digitaloffice.inventory.StockMovement;
import work.digitaloffice.inventory.StockMovementRepository;
import work.digitaloffice.inventory.StockService;
import work.digitaloffice.invoice.GstCalculator;
import work.digitaloffice.invoice.InvoiceDtos.ItemRequest;
import work.digitaloffice.invoice.InvoiceDtos.PaymentRequest;
import work.digitaloffice.invoice.TaxDocumentSupport;
import work.digitaloffice.purchase.PurchaseDtos.PurchaseRequest;
import work.digitaloffice.security.CurrentUser;

/**
 * Purchase register. Recording a purchase posts stock IN for goods and updates the product's latest
 * purchase price. Input GST is split into CGST/SGST (same state as supplier) or IGST (other state).
 */
@Service
public class PurchaseService {

    private final PurchaseRepository purchases;
    private final SupplierRepository suppliers;
    private final BusinessRepository businesses;
    private final ProductRepository products;
    private final StockService stock;
    private final StockMovementRepository movements;
    private final TaxDocumentSupport support;
    private final BusinessAccessService access;
    private final AuditService audit;
    private final JdbcTemplate jdbc;

    public PurchaseService(PurchaseRepository purchases, SupplierRepository suppliers, BusinessRepository businesses,
                           ProductRepository products, StockService stock, StockMovementRepository movements,
                           TaxDocumentSupport support, BusinessAccessService access, AuditService audit,
                           JdbcTemplate jdbc) {
        this.purchases = purchases;
        this.suppliers = suppliers;
        this.businesses = businesses;
        this.products = products;
        this.stock = stock;
        this.movements = movements;
        this.support = support;
        this.access = access;
        this.audit = audit;
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public List<Purchase> list(Long businessId, Long supplierId) {
        access.requireFinancials(businessId);
        return supplierId == null
                ? purchases.findByBusinessIdOrderByPurchaseDateDescIdDesc(businessId)
                : purchases.findByBusinessIdAndSupplierIdOrderByPurchaseDateDescIdDesc(businessId, supplierId);
    }

    @Transactional(readOnly = true)
    public Purchase get(Long businessId, Long id) {
        access.requireFinancials(businessId);
        return load(businessId, id);
    }

    @Transactional
    public Purchase create(Long businessId, PurchaseRequest req) {
        access.requireFinancials(businessId);
        Long userId = CurrentUser.id();
        Business business = businesses.findById(businessId).orElseThrow(() -> ApiException.notFound("Business"));
        support.requireStateConfigured(business);
        Supplier supplier = suppliers.findByIdAndBusinessId(req.supplierId(), businessId)
                .orElseThrow(() -> ApiException.notFound("Supplier"));

        String billNo = blankToNull(req.supplierInvoiceNumber());
        if (billNo != null && purchases.existsByBusinessIdAndSupplierIdAndSupplierInvoiceNumberIgnoreCaseAndStatus(
                businessId, supplier.getId(), billNo, "RECORDED")) {
            throw ApiException.conflict("Bill " + billNo + " from this supplier is already recorded");
        }
        boolean intra = supplier.getStateCode() == null || supplier.getStateCode().equals(business.getStateCode());

        Purchase p = new Purchase();
        p.setBusinessId(businessId);
        p.setSupplierId(supplier.getId());
        p.setSupplierInvoiceNumber(billNo);
        p.setPurchaseDate(req.purchaseDate() != null ? req.purchaseDate() : BusinessDates.today());
        p.setNotes(blankToNull(req.notes()));
        p.setCreatedBy(userId);

        List<TaxDocumentSupport.CalculatedLine> lines = support.calculate(businessId, req.items(), intra);
        for (TaxDocumentSupport.CalculatedLine l : lines) {
            ItemRequest it = l.request();
            GstCalculator.LineResult r = l.result();
            PurchaseItem item = new PurchaseItem();
            item.setProductId(it.productId());
            item.setDescription(it.description().trim());
            item.setHsnSac(blankToNull(it.hsnSac()));
            item.setQuantity(it.quantity());
            item.setUnit(blankToNull(it.unit()));
            item.setUnitPrice(it.unitPrice());
            item.setDiscount(r.discount());
            item.setDiscountPercent(it.discountPercent());
            item.setTaxRate(it.taxRate());
            item.setTaxableValue(r.taxable());
            item.setTaxAmount(r.cgst().add(r.sgst()).add(r.igst()));
            item.setLineTotal(r.total());
            p.addItem(item);
        }
        GstCalculator.Totals t = TaxDocumentSupport.totals(lines);
        p.setTaxableTotal(t.taxable());
        p.setCgstTotal(t.cgst());
        p.setSgstTotal(t.sgst());
        p.setIgstTotal(t.igst());
        p.setTaxTotal(t.cgst().add(t.sgst()).add(t.igst()));
        p.setGrandTotal(t.grandTotal());
        p = purchases.save(p);

        for (PurchaseItem item : p.getItems()) {
            if (item.getProductId() == null) continue;
            Product prod = products.findById(item.getProductId()).orElse(null);
            if (prod == null || prod.isService()) continue;
            stock.record(businessId, prod.getId(), StockService.IN, item.getQuantity(), p.getPurchaseDate(),
                    "Purchase " + (billNo != null ? billNo : "#" + p.getId()) + " - " + supplier.getName(),
                    "PURCHASE", p.getId(), userId);
            // Effective cost per unit after discount, excluding GST
            prod.setPurchasePrice(item.getTaxableValue().divide(item.getQuantity(), 2, java.math.RoundingMode.HALF_UP));
        }
        audit.log(businessId, userId, "PURCHASE", p.getId(), "CREATE",
                Map.of("supplier", supplier.getName(), "grandTotal", p.getGrandTotal()));
        return p;
    }

    @Transactional
    public Purchase recordPayment(Long businessId, Long id, PaymentRequest req) {
        access.requireFinancials(businessId);
        Long userId = CurrentUser.id();
        Purchase p = load(businessId, id);
        if (!"RECORDED".equals(p.getStatus())) {
            throw ApiException.badRequest("Purchase is cancelled");
        }
        BigDecimal outstanding = p.getGrandTotal().subtract(p.getAmountPaid());
        if (req.amount().compareTo(outstanding) > 0) {
            throw ApiException.badRequest("Amount exceeds the outstanding balance of " + outstanding);
        }
        jdbc.update("INSERT INTO do_supplier_payments (business_id, supplier_id, purchase_id, amount, paid_on, mode, "
                        + "reference, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                businessId, p.getSupplierId(), p.getId(), req.amount(),
                req.paidOn() != null ? req.paidOn() : BusinessDates.today(), req.mode(), blankToNull(req.reference()), userId);
        BigDecimal paid = p.getAmountPaid().add(req.amount());
        p.setAmountPaid(paid);
        p.setPaymentStatus(paid.compareTo(p.getGrandTotal()) >= 0 ? "PAID" : "PARTIAL");
        audit.log(businessId, userId, "PURCHASE", p.getId(), "PAYMENT", Map.of("amount", req.amount(), "mode", req.mode()));
        return p;
    }

    /**
     * Cancels an unpaid purchase and reverses its stock-in. Purchases are never hard-deleted.
     * If some of the goods were already sold, the reversal would make stock negative: that is refused unless
     * the OWNER supplies an override reason (recorded on the movement and in the audit log).
     */
    @Transactional
    public Purchase cancel(Long businessId, Long id, String overrideReason) {
        access.requireManager(businessId);
        Long userId = CurrentUser.id();
        Purchase p = load(businessId, id);
        if ("CANCELLED".equals(p.getStatus())) return p;
        if (p.getAmountPaid().signum() > 0) {
            throw ApiException.badRequest("Purchase has payments recorded and cannot be cancelled");
        }
        p.setStatus("CANCELLED");
        for (StockMovement m : movements.findByBusinessIdAndReferenceTypeAndReferenceId(businessId, "PURCHASE", p.getId())) {
            stock.record(businessId, m.getProductId(), StockService.ADJUSTMENT, m.getQuantity().negate(),
                    BusinessDates.today(), "Cancelled purchase #" + p.getId(), "PURCHASE_CANCEL", p.getId(), userId,
                    overrideReason);
        }
        audit.log(businessId, userId, "PURCHASE", p.getId(), "CANCEL", Map.of("grandTotal", p.getGrandTotal()));
        return p;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> payments(Long businessId, Long supplierId) {
        access.requireFinancials(businessId);
        return jdbc.queryForList("SELECT id, purchase_id AS \"purchaseId\", amount, paid_on AS \"paidOn\", mode, reference, "
                + "reversed_at AS \"reversedAt\", reversal_reason AS \"reversalReason\" "
                + "FROM do_supplier_payments WHERE business_id = ? AND supplier_id = ? ORDER BY paid_on DESC, id DESC",
                businessId, supplierId);
    }

    private Purchase load(Long businessId, Long id) {
        return purchases.findWithItemsByIdAndBusinessId(id, businessId)
                .orElseThrow(() -> ApiException.notFound("Purchase"));
    }
}
