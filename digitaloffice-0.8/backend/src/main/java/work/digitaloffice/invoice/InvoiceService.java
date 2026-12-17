package work.digitaloffice.invoice;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import static work.digitaloffice.common.Validation.blankToNull;
import static work.digitaloffice.common.Validation.upperOrNull;

import java.math.BigDecimal;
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
import work.digitaloffice.common.BusinessDates;
import work.digitaloffice.customer.Customer;
import work.digitaloffice.customer.CustomerRepository;
import work.digitaloffice.inventory.Product;
import work.digitaloffice.inventory.ProductRepository;
import work.digitaloffice.inventory.StockMovement;
import work.digitaloffice.inventory.StockMovementRepository;
import work.digitaloffice.inventory.StockService;
import work.digitaloffice.invoice.InvoiceDtos.CreditLineRequest;
import work.digitaloffice.invoice.InvoiceDtos.CreditNoteRequest;
import work.digitaloffice.invoice.InvoiceDtos.CreditableLine;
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
        inv.setInvoiceDate(req.invoiceDate() != null ? req.invoiceDate() : BusinessDates.today());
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

    @Transactional(readOnly = true)
    public List<Invoice> creditNotesOf(Long businessId, Long invoiceId) {
        access.require(businessId);
        load(businessId, invoiceId);
        return invoices.findByBusinessIdAndOriginalInvoiceIdOrderByIdAsc(businessId, invoiceId);
    }

    /** Per-line view of what can still be credited on an invoice (drives the credit-note dialog). */
    @Transactional(readOnly = true)
    public List<CreditableLine> creditable(Long businessId, Long invoiceId) {
        access.requireManager(businessId);
        Invoice orig = load(businessId, invoiceId);
        Map<Long, CreditNoteCalculator.LineAmounts> credited = creditedByLine(orig.getId());
        List<CreditableLine> out = new ArrayList<>();
        for (InvoiceItem o : orig.getItems()) {
            CreditNoteCalculator.LineAmounts done = credited.getOrDefault(o.getId(), CreditNoteCalculator.LineAmounts.zero());
            CreditNoteCalculator.LineAmounts rem = amounts(o).minus(done);
            boolean stocked = o.getProductId() != null
                    && products.findById(o.getProductId()).map(p -> !p.isService()).orElse(false);
            out.add(new CreditableLine(o.getId(), o.getLineNo(), o.getDescription(), o.getUnit(), o.getQuantity(),
                    done.quantity(), rem.quantity(), o.getUnitPrice(), o.getTaxRate(), rem.total(), stocked));
        }
        return out;
    }

    /**
     * Creates a (partial or full) credit note.
     * Safety: the original invoice row is locked (SELECT ... FOR UPDATE), so two simultaneous submissions are
     * serialised; credited quantities are recomputed inside the lock, so a line can never be over-credited;
     * a repeated clientRequestId returns the credit note already created (double click / retry safe).
     */
    @Transactional
    public Invoice createCreditNote(Long businessId, Long invoiceId, CreditNoteRequest req) {
        access.requireManager(businessId);
        Long userId = CurrentUser.id();
        String requestId = blankToNull(req.clientRequestId());
        if (requestId != null) {
            List<Long> existing = jdbc.queryForList("SELECT id FROM do_invoices WHERE business_id = ? AND client_request_id = ?",
                    Long.class, businessId, requestId);
            if (!existing.isEmpty()) return load(businessId, existing.get(0)); // idempotent replay
        }

        // Lock the original invoice for the rest of the transaction
        List<Long> locked = jdbc.queryForList("SELECT id FROM do_invoices WHERE id = ? AND business_id = ? FOR UPDATE",
                Long.class, invoiceId, businessId);
        if (locked.isEmpty()) throw ApiException.notFound("Invoice");
        if (requestId != null) { // re-check after acquiring the lock (a parallel request may have just committed)
            List<Long> existing = jdbc.queryForList("SELECT id FROM do_invoices WHERE business_id = ? AND client_request_id = ?",
                    Long.class, businessId, requestId);
            if (!existing.isEmpty()) return load(businessId, existing.get(0));
        }

        Invoice orig = load(businessId, invoiceId);
        if (!Invoice.TAX_INVOICE.equals(orig.getInvoiceType())) {
            throw ApiException.badRequest("Credit notes can only be created for tax invoices");
        }
        if ("CANCELLED".equals(orig.getStatus())) {
            throw ApiException.badRequest("Invoice is cancelled");
        }
        if ("FULL".equals(orig.getCreditStatus())) {
            throw ApiException.conflict("Invoice " + orig.getInvoiceNumber() + " is already fully credited");
        }

        Map<Long, CreditNoteCalculator.LineAmounts> credited = creditedByLine(orig.getId());
        Map<Long, InvoiceItem> byId = new java.util.LinkedHashMap<>();
        orig.getItems().forEach(i -> byId.put(i.getId(), i));

        // Requested quantities per original line (empty = everything remaining)
        Map<Long, BigDecimal> wanted = new java.util.LinkedHashMap<>();
        if (req.lines() == null || req.lines().isEmpty()) {
            for (InvoiceItem o : orig.getItems()) {
                BigDecimal rem = o.getQuantity().subtract(credited.getOrDefault(o.getId(), CreditNoteCalculator.LineAmounts.zero()).quantity());
                if (rem.signum() > 0) wanted.put(o.getId(), rem);
            }
        } else {
            for (CreditLineRequest l : req.lines()) {
                if (!byId.containsKey(l.invoiceItemId())) {
                    throw ApiException.badRequest("Line " + l.invoiceItemId() + " does not belong to this invoice");
                }
                wanted.merge(l.invoiceItemId(), l.quantity(), BigDecimal::add);
            }
        }
        if (wanted.isEmpty()) throw ApiException.conflict("Nothing left to credit on this invoice");

        Invoice cn = new Invoice();
        cn.setBusinessId(businessId);
        cn.setCustomerId(orig.getCustomerId());
        cn.setInvoiceType(Invoice.CREDIT_NOTE);
        cn.setOriginalInvoiceId(orig.getId());
        cn.setInvoiceDate(BusinessDates.today());
        cn.setPlaceOfSupplyStateCode(orig.getPlaceOfSupplyStateCode());
        cn.setSupplyType(orig.getSupplyType());
        cn.setCustomerName(orig.getCustomerName());
        cn.setCustomerGstin(orig.getCustomerGstin());
        cn.setCustomerAddress(orig.getCustomerAddress());
        String reason = blankToNull(req.reason());
        cn.setCreditReason(reason);
        cn.setNotes("Credit note against " + orig.getInvoiceNumber() + " dated " + orig.getInvoiceDate()
                + (reason != null ? "\nReason: " + reason : ""));
        cn.setClientRequestId(requestId);
        cn.setCreatedBy(userId);
        cn.setPaymentStatus("NA");

        BigDecimal subtotal = BigDecimal.ZERO, discount = BigDecimal.ZERO, taxable = BigDecimal.ZERO;
        BigDecimal cgst = BigDecimal.ZERO, sgst = BigDecimal.ZERO, igst = BigDecimal.ZERO;
        int lineNo = 1;
        for (Map.Entry<Long, BigDecimal> e : wanted.entrySet()) {
            InvoiceItem o = byId.get(e.getKey());
            CreditNoteCalculator.LineAmounts orgAmt = amounts(o);
            CreditNoteCalculator.LineAmounts rem = orgAmt.minus(credited.getOrDefault(o.getId(), CreditNoteCalculator.LineAmounts.zero()));
            CreditNoteCalculator.LineAmounts c;
            try {
                c = CreditNoteCalculator.credit(orgAmt, rem, e.getValue());
            } catch (IllegalArgumentException ex) {
                throw ApiException.badRequest("Line " + o.getLineNo() + " (" + o.getDescription() + "): " + ex.getMessage());
            }
            InvoiceItem it = new InvoiceItem();
            it.setOriginalItemId(o.getId());
            it.setProductId(o.getProductId());
            it.setLineNo(lineNo++);
            it.setDescription(o.getDescription());
            it.setHsnSac(o.getHsnSac());
            it.setQuantity(c.quantity());
            it.setUnit(o.getUnit());
            it.setUnitPrice(o.getUnitPrice());
            it.setDiscount(c.discount());
            it.setDiscountPercent(o.getDiscountPercent());
            it.setTaxableValue(c.taxable());
            it.setTaxRate(o.getTaxRate());
            it.setCgstAmount(c.cgst());
            it.setSgstAmount(c.sgst());
            it.setIgstAmount(c.igst());
            it.setLineTotal(c.total());
            cn.addItem(it);
            subtotal = subtotal.add(c.taxable().add(c.discount()));
            discount = discount.add(c.discount());
            taxable = taxable.add(c.taxable());
            cgst = cgst.add(c.cgst());
            sgst = sgst.add(c.sgst());
            igst = igst.add(c.igst());
        }
        BigDecimal exact = taxable.add(cgst).add(sgst).add(igst);
        // Credit the exact value (no rounding to the rupee) so credits sum precisely to the invoice value; when this
        // note completes the invoice, absorb the original round-off so total credited == invoice grand total.
        boolean completes = isComplete(orig, credited, wanted);
        BigDecimal roundOff = BigDecimal.ZERO.setScale(2);
        if (completes) {
            BigDecimal remainingValue = orig.getGrandTotal().subtract(orig.getCreditedTotal());
            roundOff = remainingValue.subtract(exact);
            if (roundOff.abs().compareTo(BigDecimal.ONE) > 0) roundOff = BigDecimal.ZERO.setScale(2); // safety: never hide a real difference
        }
        cn.setSubtotal(subtotal);
        cn.setDiscountTotal(discount);
        cn.setTaxableTotal(taxable);
        cn.setCgstTotal(cgst);
        cn.setSgstTotal(sgst);
        cn.setIgstTotal(igst);
        cn.setRoundOff(roundOff);
        cn.setGrandTotal(exact.add(roundOff));

        cn.setInvoiceNumber(numbers.next(businessId, "CREDIT_NOTE", "CN", cn.getInvoiceDate()));
        cn = invoices.save(cn);

        // Update the original invoice
        BigDecimal newCredited = orig.getCreditedTotal().add(cn.getGrandTotal());
        orig.setCreditedTotal(newCredited);
        orig.setCreditStatus(completes ? "FULL" : "PARTIAL");
        if (orig.getAmountPaid().compareTo(BigDecimal.ZERO) > 0
                && orig.getAmountPaid().add(newCredited).compareTo(orig.getGrandTotal()) >= 0) {
            orig.setPaymentStatus("PAID"); // nothing left to collect
        }

        // Goods returned -> stock back in (optional)
        if (req.restock()) {
            for (InvoiceItem it : cn.getItems()) {
                if (it.getProductId() == null) continue;
                Product p = products.findById(it.getProductId()).orElse(null);
                if (p != null && !p.isService()) {
                    stock.record(businessId, p.getId(), StockService.IN, it.getQuantity(), cn.getInvoiceDate(),
                            "Goods returned - credit note " + cn.getInvoiceNumber(), "CREDIT_NOTE", cn.getId(), userId);
                }
            }
        }

        Map<String, Object> details = new java.util.LinkedHashMap<>();
        details.put("original", orig.getInvoiceNumber());
        details.put("creditNote", cn.getInvoiceNumber());
        details.put("amount", cn.getGrandTotal());
        details.put("creditStatus", orig.getCreditStatus());
        details.put("restock", req.restock());
        if (reason != null) details.put("reason", reason);
        audit.log(businessId, userId, "INVOICE", cn.getId(), "CREDIT_NOTE", details);
        return cn;
    }

    /** Sum of already-issued credit-note lines per original invoice line. */
    private Map<Long, CreditNoteCalculator.LineAmounts> creditedByLine(Long originalInvoiceId) {
        Map<Long, CreditNoteCalculator.LineAmounts> out = new java.util.HashMap<>();
        jdbc.query("""
                SELECT ci.original_item_id, SUM(ci.quantity), SUM(ci.discount), SUM(ci.taxable_value),
                       SUM(ci.cgst_amount), SUM(ci.sgst_amount), SUM(ci.igst_amount), SUM(ci.line_total)
                FROM do_invoice_items ci JOIN do_invoices cn ON cn.id = ci.invoice_id
                WHERE cn.original_invoice_id = ? AND cn.invoice_type = 'CREDIT_NOTE' AND cn.status = 'ISSUED'
                  AND ci.original_item_id IS NOT NULL
                GROUP BY ci.original_item_id
                """, rs -> {
            out.put(rs.getLong(1), new CreditNoteCalculator.LineAmounts(rs.getBigDecimal(2), rs.getBigDecimal(3),
                    rs.getBigDecimal(4), rs.getBigDecimal(5), rs.getBigDecimal(6), rs.getBigDecimal(7), rs.getBigDecimal(8)));
        }, originalInvoiceId);
        return out;
    }

    private static CreditNoteCalculator.LineAmounts amounts(InvoiceItem i) {
        return new CreditNoteCalculator.LineAmounts(i.getQuantity(), nz(i.getDiscount()), i.getTaxableValue(),
                nz(i.getCgstAmount()), nz(i.getSgstAmount()), nz(i.getIgstAmount()), i.getLineTotal());
    }

    /** True when, after crediting `wanted`, every line of the invoice is fully credited. */
    private static boolean isComplete(Invoice orig, Map<Long, CreditNoteCalculator.LineAmounts> credited, Map<Long, BigDecimal> wanted) {
        for (InvoiceItem o : orig.getItems()) {
            BigDecimal done = credited.getOrDefault(o.getId(), CreditNoteCalculator.LineAmounts.zero()).quantity()
                    .add(wanted.getOrDefault(o.getId(), BigDecimal.ZERO));
            if (done.compareTo(o.getQuantity()) < 0) return false;
        }
        return true;
    }

    private static BigDecimal nz(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v;
    }

    @Transactional
    public Invoice recordPayment(Long businessId, Long invoiceId, PaymentRequest req) {
        access.require(businessId);
        Long userId = CurrentUser.id();
        lockInvoiceRow(businessId, invoiceId);
        Invoice inv = load(businessId, invoiceId);
        if (!Invoice.TAX_INVOICE.equals(inv.getInvoiceType()) || "CANCELLED".equals(inv.getStatus())) {
            throw ApiException.badRequest("Payments can only be recorded on active tax invoices");
        }
        BigDecimal outstanding = inv.getOutstanding(); // total - paid - credited
        if (outstanding.signum() <= 0) {
            throw ApiException.badRequest("Nothing is outstanding on this invoice");
        }
        if (req.amount().compareTo(outstanding) > 0) {
            throw ApiException.badRequest("Amount exceeds the outstanding balance of " + outstanding);
        }
        jdbc.update("INSERT INTO do_invoice_payments (invoice_id, amount, paid_on, mode, reference, created_by) "
                        + "VALUES (?, ?, ?, ?, ?, ?)",
                inv.getId(), req.amount(), req.paidOn() != null ? req.paidOn() : BusinessDates.today(), req.mode(),
                blankToNull(req.reference()), userId);
        BigDecimal paid = inv.getAmountPaid().add(req.amount());
        inv.setAmountPaid(paid);
        inv.setPaymentStatus(paid.add(inv.getCreditedTotal()).compareTo(inv.getGrandTotal()) >= 0 ? "PAID" : "PARTIAL");
        audit.log(businessId, userId, "INVOICE", inv.getId(), "PAYMENT",
                Map.of("amount", req.amount(), "mode", req.mode()));
        return inv;
    }

    /** Cancels an unpaid invoice and reverses its stock movements. Invoices are never hard-deleted. */
    @Transactional
    public Invoice cancel(Long businessId, Long invoiceId) {
        access.requireManager(businessId);
        Long userId = CurrentUser.id();
        lockInvoiceRow(businessId, invoiceId);
        Invoice inv = load(businessId, invoiceId);
        if ("CANCELLED".equals(inv.getStatus())) {
            return inv;
        }
        if (inv.getAmountPaid().signum() > 0) {
            throw ApiException.badRequest("Invoice has payments recorded; issue a credit note instead");
        }
        if (inv.getCreditedTotal().signum() > 0) {
            throw ApiException.badRequest("Invoice has credit notes; issue a further credit note instead of cancelling");
        }
        if (Invoice.CREDIT_NOTE.equals(inv.getInvoiceType())) {
            throw ApiException.badRequest("Credit notes cannot be cancelled");
        }
        inv.setStatus("CANCELLED");
        for (StockMovement m : movements.findByBusinessIdAndReferenceTypeAndReferenceId(businessId, "INVOICE", inv.getId())) {
            // Reversal of an OUT always increases stock, so the negative-stock rule never blocks it.
            stock.record(businessId, m.getProductId(), StockService.ADJUSTMENT, m.getQuantity().negate(),
                    BusinessDates.today(), "Cancelled " + inv.getInvoiceNumber(), "INVOICE_CANCEL", inv.getId(), userId);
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

    /**
     * Serialize operations that validate or change invoice financial state.
     * Call inside an active transaction and before loading mutable invoice totals.
     */
    private void lockInvoiceRow(Long businessId, Long invoiceId) {
        List<Long> locked = jdbc.queryForList(
                "SELECT id FROM do_invoices WHERE id = ? AND business_id = ? FOR UPDATE",
                Long.class, invoiceId, businessId);
        if (locked.isEmpty()) {
            throw ApiException.notFound("Invoice");
        }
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

@Transactional(readOnly = true)
    public Page<Invoice> page(Long businessId, String q, Pageable pageable) {
        access.require(businessId);
        return invoices.searchPage(businessId, q, pageable);
    }
}
