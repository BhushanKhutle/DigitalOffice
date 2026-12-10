package work.digitaloffice.invoice;

import static work.digitaloffice.common.Validation.blankToNull;
import static work.digitaloffice.common.Validation.upperOrNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import work.digitaloffice.business.Business;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.business.BusinessRepository;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.AuditService;
import work.digitaloffice.customer.Customer;
import work.digitaloffice.customer.CustomerRepository;
import work.digitaloffice.inventory.Product;
import work.digitaloffice.inventory.ProductRepository;
import work.digitaloffice.inventory.StockMovement;
import work.digitaloffice.inventory.StockMovementRepository;
import work.digitaloffice.inventory.StockService;
import work.digitaloffice.invoice.InvoiceDtos.InvoiceRequest;
import work.digitaloffice.invoice.InvoiceDtos.ItemRequest;
import work.digitaloffice.invoice.InvoiceDtos.PaymentRequest;
import work.digitaloffice.security.CurrentUser;

@Service
public class InvoiceService {

    private final InvoiceRepository invoices;
    private final BusinessRepository businesses;
    private final CustomerRepository customers;
    private final ProductRepository products;
    private final StockService stock;
    private final StockMovementRepository movements;
    private final DocumentNumberService numbers;
    private final BusinessAccessService access;
    private final AuditService audit;
    private final JdbcTemplate jdbc;

    public InvoiceService(InvoiceRepository invoices, BusinessRepository businesses, CustomerRepository customers,
                          ProductRepository products, StockService stock, StockMovementRepository movements,
                          DocumentNumberService numbers, BusinessAccessService access, AuditService audit,
                          JdbcTemplate jdbc) {
        this.invoices = invoices;
        this.businesses = businesses;
        this.customers = customers;
        this.products = products;
        this.stock = stock;
        this.movements = movements;
        this.numbers = numbers;
        this.access = access;
        this.audit = audit;
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public List<Invoice> list(Long businessId) {
        access.require(businessId);
        return invoices.findByBusinessIdOrderByInvoiceDateDescIdDesc(businessId);
    }

    @Transactional(readOnly = true)
    public Invoice get(Long businessId, Long invoiceId) {
        access.require(businessId);
        return load(businessId, invoiceId);
    }

    @Transactional
    public Invoice create(Long businessId, InvoiceRequest req) {
        access.require(businessId);
        Long userId = CurrentUser.id();
        Business business = businesses.findById(businessId).orElseThrow(() -> ApiException.notFound("Business"));
        if (business.getStateCode() == null) {
            throw ApiException.badRequest("Set your business state in Business Profile before creating invoices");
        }

        Customer customer = null;
        if (req.customerId() != null) {
            customer = customers.findByIdAndBusinessId(req.customerId(), businessId)
                    .orElseThrow(() -> ApiException.notFound("Customer"));
        }
        String customerName = customer != null ? customer.getName() : blankToNull(req.customerName());
        if (customerName == null) {
            throw ApiException.badRequest("Customer name is required");
        }

        String pos = firstNonNull(blankToNull(req.placeOfSupplyStateCode()),
                customer != null ? customer.getStateCode() : null, business.getStateCode());
        boolean intra = pos.equals(business.getStateCode());

        Invoice inv = new Invoice();
        inv.setBusinessId(businessId);
        inv.setCustomerId(customer != null ? customer.getId() : null);
        inv.setInvoiceType(Invoice.TAX_INVOICE);
        inv.setInvoiceDate(req.invoiceDate() != null ? req.invoiceDate() : LocalDate.now());
        inv.setDueDate(req.dueDate());
        inv.setPlaceOfSupplyStateCode(pos);
        inv.setSupplyType(intra ? "INTRA" : "INTER");
        inv.setCustomerName(customerName);
        inv.setCustomerGstin(customer != null ? customer.getGstin() : upperOrNull(req.customerGstin()));
        inv.setCustomerAddress(customer != null ? customer.getBillingAddress() : blankToNull(req.customerAddress()));
        inv.setNotes(blankToNull(req.notes()));
        inv.setCreatedBy(userId);

        requireStock(businessId, req.items());

        List<GstCalculator.LineResult> results = new ArrayList<>();
        int lineNo = 1;
        for (ItemRequest it : req.items()) {
            if (it.productId() != null) {
                products.findByIdAndBusinessId(it.productId(), businessId)
                        .orElseThrow(() -> ApiException.notFound("Product"));
            }
            GstCalculator.LineResult r = GstCalculator.line(
                    new GstCalculator.LineInput(it.quantity(), it.unitPrice(), it.effectiveDiscount(), it.taxRate()), intra);
            results.add(r);

            InvoiceItem item = new InvoiceItem();
            item.setProductId(it.productId());
            item.setLineNo(lineNo++);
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
            inv.addItem(item);
        }
        applyTotals(inv, GstCalculator.totals(results));

        inv.setInvoiceNumber(numbers.next(businessId, "INVOICE", business.getInvoicePrefix(), inv.getInvoiceDate()));
        inv = invoices.save(inv);

        // Stock out for goods (services are skipped)
        for (InvoiceItem item : inv.getItems()) {
            if (item.getProductId() == null) continue;
            Product p = products.findById(item.getProductId()).orElse(null);
            if (p != null && !p.isService()) {
                stock.record(businessId, p.getId(), StockService.OUT, item.getQuantity(), inv.getInvoiceDate(),
                        "Invoice " + inv.getInvoiceNumber(), "INVOICE", inv.getId(), userId);
            }
        }
        audit.log(businessId, userId, "INVOICE", inv.getId(), "CREATE",
                Map.of("number", inv.getInvoiceNumber(), "grandTotal", inv.getGrandTotal()));
        return inv;
    }

    /** Creates a credit note that mirrors the original invoice's lines (full credit). */
    @Transactional
    public Invoice createCreditNote(Long businessId, Long invoiceId) {
        access.requireManager(businessId);
        Long userId = CurrentUser.id();
        Invoice orig = load(businessId, invoiceId);
        if (!Invoice.TAX_INVOICE.equals(orig.getInvoiceType())) {
            throw ApiException.badRequest("Credit notes can only be created for tax invoices");
        }
        if ("CANCELLED".equals(orig.getStatus())) {
            throw ApiException.badRequest("Invoice is cancelled");
        }
        Invoice cn = new Invoice();
        cn.setBusinessId(businessId);
        cn.setCustomerId(orig.getCustomerId());
        cn.setInvoiceType(Invoice.CREDIT_NOTE);
        cn.setOriginalInvoiceId(orig.getId());
        cn.setInvoiceDate(LocalDate.now());
        cn.setPlaceOfSupplyStateCode(orig.getPlaceOfSupplyStateCode());
        cn.setSupplyType(orig.getSupplyType());
        cn.setCustomerName(orig.getCustomerName());
        cn.setCustomerGstin(orig.getCustomerGstin());
        cn.setCustomerAddress(orig.getCustomerAddress());
        cn.setNotes("Credit note against " + orig.getInvoiceNumber());
        cn.setCreatedBy(userId);
        for (InvoiceItem o : orig.getItems()) {
            InvoiceItem c = new InvoiceItem();
            c.setProductId(o.getProductId());
            c.setLineNo(o.getLineNo());
            c.setDescription(o.getDescription());
            c.setHsnSac(o.getHsnSac());
            c.setQuantity(o.getQuantity());
            c.setUnit(o.getUnit());
            c.setUnitPrice(o.getUnitPrice());
            c.setDiscount(o.getDiscount());
            c.setDiscountPercent(o.getDiscountPercent());
            c.setTaxableValue(o.getTaxableValue());
            c.setTaxRate(o.getTaxRate());
            c.setCgstAmount(o.getCgstAmount());
            c.setSgstAmount(o.getSgstAmount());
            c.setIgstAmount(o.getIgstAmount());
            c.setLineTotal(o.getLineTotal());
            cn.addItem(c);
        }
        cn.setSubtotal(orig.getSubtotal());
        cn.setDiscountTotal(orig.getDiscountTotal());
        cn.setTaxableTotal(orig.getTaxableTotal());
        cn.setCgstTotal(orig.getCgstTotal());
        cn.setSgstTotal(orig.getSgstTotal());
        cn.setIgstTotal(orig.getIgstTotal());
        cn.setRoundOff(orig.getRoundOff());
        cn.setGrandTotal(orig.getGrandTotal());
        cn.setPaymentStatus("NA");

        Business business = businesses.findById(businessId).orElseThrow(() -> ApiException.notFound("Business"));
        cn.setInvoiceNumber(numbers.next(businessId, "CREDIT_NOTE", "CN", cn.getInvoiceDate()));
        cn = invoices.save(cn);
        audit.log(businessId, userId, "INVOICE", cn.getId(), "CREDIT_NOTE",
                Map.of("original", orig.getInvoiceNumber(), "business", business.getName()));
        return cn;
    }

    @Transactional
    public Invoice recordPayment(Long businessId, Long invoiceId, PaymentRequest req) {
        access.require(businessId);
        Long userId = CurrentUser.id();
        Invoice inv = load(businessId, invoiceId);
        if (!Invoice.TAX_INVOICE.equals(inv.getInvoiceType()) || "CANCELLED".equals(inv.getStatus())) {
            throw ApiException.badRequest("Payments can only be recorded on active tax invoices");
        }
        BigDecimal outstanding = inv.getGrandTotal().subtract(inv.getAmountPaid());
        if (req.amount().compareTo(outstanding) > 0) {
            throw ApiException.badRequest("Amount exceeds the outstanding balance of " + outstanding);
        }
        jdbc.update("INSERT INTO do_invoice_payments (invoice_id, amount, paid_on, mode, reference, created_by) "
                        + "VALUES (?, ?, ?, ?, ?, ?)",
                inv.getId(), req.amount(), req.paidOn() != null ? req.paidOn() : LocalDate.now(), req.mode(),
                blankToNull(req.reference()), userId);
        BigDecimal paid = inv.getAmountPaid().add(req.amount());
        inv.setAmountPaid(paid);
        inv.setPaymentStatus(paid.compareTo(inv.getGrandTotal()) >= 0 ? "PAID" : "PARTIAL");
        audit.log(businessId, userId, "INVOICE", inv.getId(), "PAYMENT",
                Map.of("amount", req.amount(), "mode", req.mode()));
        return inv;
    }

    /** Cancels an unpaid invoice and reverses its stock movements. Invoices are never hard-deleted. */
    @Transactional
    public Invoice cancel(Long businessId, Long invoiceId) {
        access.requireManager(businessId);
        Long userId = CurrentUser.id();
        Invoice inv = load(businessId, invoiceId);
        if ("CANCELLED".equals(inv.getStatus())) {
            return inv;
        }
        if (inv.getAmountPaid().signum() > 0) {
            throw ApiException.badRequest("Invoice has payments recorded; issue a credit note instead");
        }
        inv.setStatus("CANCELLED");
        for (StockMovement m : movements.findByBusinessIdAndReferenceTypeAndReferenceId(businessId, "INVOICE", inv.getId())) {
            stock.record(businessId, m.getProductId(), StockService.ADJUSTMENT, m.getQuantity().negate(),
                    LocalDate.now(), "Cancelled " + inv.getInvoiceNumber(), "INVOICE_CANCEL", inv.getId(), userId);
        }
        audit.log(businessId, userId, "INVOICE", inv.getId(), "CANCEL", Map.of("number", inv.getInvoiceNumber()));
        return inv;
    }

    /**
     * Blocks the invoice if any stocked product does not have enough stock (zero stock included).
     * Quantities of the same product on several lines are added together. Product rows are locked
     * (in id order) so two invoices created at the same moment cannot both sell the last units.
     * Services and free-text lines are not checked.
     */
    private void requireStock(Long businessId, List<ItemRequest> items) {
        Map<Long, BigDecimal> needed = new TreeMap<>(); // sorted ids = consistent lock order
        for (ItemRequest it : items) {
            if (it.productId() != null) needed.merge(it.productId(), it.quantity(), BigDecimal::add);
        }
        if (needed.isEmpty()) return;
        List<String> problems = new ArrayList<>();
        for (Map.Entry<Long, BigDecimal> e : needed.entrySet()) {
            jdbc.queryForList("SELECT id FROM do_products WHERE id = ? AND business_id = ? FOR UPDATE",
                    Long.class, e.getKey(), businessId);
            Product p = products.findByIdAndBusinessId(e.getKey(), businessId)
                    .orElseThrow(() -> ApiException.notFound("Product"));
            if (p.isService()) continue;
            BigDecimal available = jdbc.queryForObject(
                    "SELECT COALESCE(SUM(quantity), 0) FROM do_stock_movements WHERE business_id = ? AND product_id = ?",
                    BigDecimal.class, businessId, p.getId());
            if (available == null) available = BigDecimal.ZERO;
            if (available.compareTo(e.getValue()) < 0) {
                problems.add(p.getName() + " (available " + plain(available) + " " + p.getUnit()
                        + ", required " + plain(e.getValue()) + ")");
            }
        }
        if (!problems.isEmpty()) {
            throw ApiException.badRequest("Not enough stock: " + String.join("; ", problems)
                    + ". Record a purchase or stock inward first.");
        }
    }

    private static String plain(BigDecimal v) {
        return v.signum() == 0 ? "0" : v.stripTrailingZeros().toPlainString();
    }

    private Invoice load(Long businessId, Long invoiceId) {
        return invoices.findWithItemsByIdAndBusinessId(invoiceId, businessId)
                .orElseThrow(() -> ApiException.notFound("Invoice"));
    }

    private static void applyTotals(Invoice inv, GstCalculator.Totals t) {
        inv.setSubtotal(t.subtotal());
        inv.setDiscountTotal(t.discount());
        inv.setTaxableTotal(t.taxable());
        inv.setCgstTotal(t.cgst());
        inv.setSgstTotal(t.sgst());
        inv.setIgstTotal(t.igst());
        inv.setRoundOff(t.roundOff());
        inv.setGrandTotal(t.grandTotal());
    }

    @SafeVarargs
    private static <T> T firstNonNull(T... values) {
        for (T v : values) {
            if (v != null) return v;
        }
        return null;
    }
}
