package work.digitaloffice.report;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.BusinessDates;

/**
 * Business reports computed directly from transactional tables (read-only SQL, parameterised).
 * GST figures are a management summary to help prepare returns - not a filing-ready GSTR export.
 */
@RestController
@RequestMapping("/api/businesses/{businessId}/reports")
public class ReportController {

    private final JdbcTemplate jdbc;
    private final BusinessAccessService access;

    public ReportController(JdbcTemplate jdbc, BusinessAccessService access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    /** Output tax (sales) vs input tax (purchases) with rate-wise breakdown. Credit notes reduce output tax. */
    @GetMapping("/gst-summary")
    @Transactional(readOnly = true)
    public Map<String, Object> gstSummary(@PathVariable Long businessId,
                                          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        access.requireFinancials(businessId);
        LocalDate[] r = range(from, to);
        Object[] args = {businessId, Date.valueOf(r[0]), Date.valueOf(r[1])};

        Map<String, Object> output = jdbc.queryForMap("""
                SELECT COALESCE(SUM(CASE WHEN invoice_type = 'CREDIT_NOTE' THEN -taxable_total ELSE taxable_total END), 0) AS taxable,
                       COALESCE(SUM(CASE WHEN invoice_type = 'CREDIT_NOTE' THEN -cgst_total ELSE cgst_total END), 0) AS cgst,
                       COALESCE(SUM(CASE WHEN invoice_type = 'CREDIT_NOTE' THEN -sgst_total ELSE sgst_total END), 0) AS sgst,
                       COALESCE(SUM(CASE WHEN invoice_type = 'CREDIT_NOTE' THEN -igst_total ELSE igst_total END), 0) AS igst,
                       COUNT(*) FILTER (WHERE invoice_type = 'TAX_INVOICE') AS invoices,
                       COUNT(*) FILTER (WHERE invoice_type = 'CREDIT_NOTE') AS "creditNotes"
                FROM do_invoices
                WHERE business_id = ? AND status = 'ISSUED' AND invoice_date BETWEEN ? AND ?
                """, args);

        List<Map<String, Object>> outputByRate = jdbc.queryForList("""
                SELECT ii.tax_rate AS rate,
                       SUM(CASE WHEN i.invoice_type = 'CREDIT_NOTE' THEN -ii.taxable_value ELSE ii.taxable_value END) AS taxable,
                       SUM(CASE WHEN i.invoice_type = 'CREDIT_NOTE' THEN -(ii.cgst_amount + ii.sgst_amount + ii.igst_amount)
                                ELSE ii.cgst_amount + ii.sgst_amount + ii.igst_amount END) AS tax
                FROM do_invoice_items ii JOIN do_invoices i ON i.id = ii.invoice_id
                WHERE i.business_id = ? AND i.status = 'ISSUED' AND i.invoice_date BETWEEN ? AND ?
                GROUP BY ii.tax_rate ORDER BY ii.tax_rate
                """, args);

        List<Map<String, Object>> hsnSummary = jdbc.queryForList("""
                SELECT COALESCE(ii.hsn_sac, '-') AS "hsnSac", ii.tax_rate AS rate,
                       SUM(CASE WHEN i.invoice_type = 'CREDIT_NOTE' THEN -ii.quantity ELSE ii.quantity END) AS quantity,
                       SUM(CASE WHEN i.invoice_type = 'CREDIT_NOTE' THEN -ii.taxable_value ELSE ii.taxable_value END) AS taxable,
                       SUM(CASE WHEN i.invoice_type = 'CREDIT_NOTE' THEN -ii.cgst_amount ELSE ii.cgst_amount END) AS cgst,
                       SUM(CASE WHEN i.invoice_type = 'CREDIT_NOTE' THEN -ii.sgst_amount ELSE ii.sgst_amount END) AS sgst,
                       SUM(CASE WHEN i.invoice_type = 'CREDIT_NOTE' THEN -ii.igst_amount ELSE ii.igst_amount END) AS igst
                FROM do_invoice_items ii JOIN do_invoices i ON i.id = ii.invoice_id
                WHERE i.business_id = ? AND i.status = 'ISSUED' AND i.invoice_date BETWEEN ? AND ?
                GROUP BY ii.hsn_sac, ii.tax_rate ORDER BY ii.hsn_sac, ii.tax_rate
                """, args);

        Map<String, Object> input = jdbc.queryForMap("""
                SELECT COALESCE(SUM(taxable_total), 0) AS taxable, COALESCE(SUM(cgst_total), 0) AS cgst,
                       COALESCE(SUM(sgst_total), 0) AS sgst, COALESCE(SUM(igst_total), 0) AS igst,
                       COUNT(*) AS purchases
                FROM do_purchases
                WHERE business_id = ? AND status = 'RECORDED' AND purchase_date BETWEEN ? AND ?
                """, args);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("from", r[0].toString());
        out.put("to", r[1].toString());
        out.put("output", output);
        out.put("outputByRate", outputByRate);
        out.put("hsnSummary", hsnSummary);
        out.put("input", input);
        return out;
    }

    /**
     * GSTR-1 working data for a period: line-level rows for every issued tax invoice and credit note,
     * with customer GSTIN and place of supply, so the browser can build the B2B, B2CL, B2CS, CDNR and HSN sheets.
     * Cancelled documents are excluded. Rate-wise grouping per invoice is done client-side.
     */
    @GetMapping("/gstr1")
    @Transactional(readOnly = true)
    public Map<String, Object> gstr1(@PathVariable Long businessId,
                                     @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                     @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        access.requireFinancials(businessId);
        LocalDate[] r = range(from, to);
        List<Map<String, Object>> lines = jdbc.queryForList("""
                SELECT i.id AS "invoiceId", i.invoice_number AS "number", i.invoice_type AS "type", i.invoice_date AS "date",
                       i.customer_name AS "customerName", COALESCE(i.customer_gstin, '') AS "customerGstin",
                       i.place_of_supply_state_code AS "pos", i.supply_type AS "supplyType", i.grand_total AS "invoiceValue",
                       o.invoice_number AS "originalNumber", o.invoice_date AS "originalDate",
                       ii.hsn_sac AS "hsnSac", ii.description, ii.unit, ii.quantity, ii.tax_rate AS "rate",
                       ii.taxable_value AS "taxable", ii.cgst_amount AS "cgst", ii.sgst_amount AS "sgst", ii.igst_amount AS "igst"
                FROM do_invoices i
                JOIN do_invoice_items ii ON ii.invoice_id = i.id
                LEFT JOIN do_invoices o ON o.id = i.original_invoice_id
                WHERE i.business_id = ? AND i.status = 'ISSUED' AND i.invoice_date BETWEEN ? AND ?
                ORDER BY i.invoice_date, i.invoice_number, ii.line_no
                """, businessId, Date.valueOf(r[0]), Date.valueOf(r[1]));
        Map<String, Object> biz = jdbc.queryForMap("SELECT name, gstin, state_code AS \"stateCode\" FROM do_businesses WHERE id = ?", businessId);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("from", r[0].toString());
        out.put("to", r[1].toString());
        out.put("business", biz);
        out.put("lines", lines);
        return out;
    }

    /**
     * Outstanding receivables by customer. Outstanding = total - paid - credited; invoices with nothing left
     * (paid, fully credited, or a mix) are excluded.
     */
    @GetMapping("/receivables")
    @Transactional(readOnly = true)
    public List<Map<String, Object>> receivables(@PathVariable Long businessId) {
        access.requireFinancials(businessId);
        Date today = Date.valueOf(BusinessDates.today());
        return jdbc.queryForList("""
                SELECT customer_name AS "customerName", COUNT(*) AS invoices,
                       SUM(grand_total) AS invoiced, SUM(amount_paid) AS paid, SUM(credited_total) AS credited,
                       SUM(grand_total - amount_paid - credited_total) AS outstanding,
                       MIN(invoice_date) AS "oldestInvoice",
                       MIN(due_date) FILTER (WHERE due_date IS NOT NULL) AS "earliestDue",
                       COUNT(*) FILTER (WHERE due_date < ?) AS overdue
                FROM do_invoices
                WHERE business_id = ? AND invoice_type = 'TAX_INVOICE' AND status = 'ISSUED'
                  AND grand_total - amount_paid - credited_total > 0
                GROUP BY customer_name
                ORDER BY outstanding DESC
                """, today, businessId);
    }

    /**
     * Unpaid invoices with customer contact details, for payment reminders.
     * daysOverdue is measured from the due date, or from the invoice date when there is no due date.
     */
    @GetMapping("/unpaid-invoices")
    @Transactional(readOnly = true)
    public List<Map<String, Object>> unpaidInvoices(@PathVariable Long businessId) {
        // Reminders are an operational tool (staff may send them), not a financial report.
        access.require(businessId);
        return jdbc.queryForList("""
                SELECT i.id, i.invoice_number AS "invoiceNumber", i.invoice_date AS "invoiceDate", i.due_date AS "dueDate",
                       i.customer_name AS "customerName", c.phone, c.email,
                       i.grand_total AS "grandTotal", i.amount_paid AS "amountPaid", i.credited_total AS "creditedTotal",
                       i.grand_total - i.amount_paid - i.credited_total AS outstanding,
                       ?::date - COALESCE(i.due_date, i.invoice_date) AS "daysOverdue"
                FROM do_invoices i LEFT JOIN do_customers c ON c.id = i.customer_id
                WHERE i.business_id = ? AND i.invoice_type = 'TAX_INVOICE' AND i.status = 'ISSUED'
                  AND i.grand_total - i.amount_paid - i.credited_total > 0
                ORDER BY "daysOverdue" DESC, i.invoice_date
                """, Date.valueOf(BusinessDates.today()), businessId);
    }

    /** Outstanding payables by supplier. */
    @GetMapping("/payables")
    @Transactional(readOnly = true)
    public List<Map<String, Object>> payables(@PathVariable Long businessId) {
        access.requireFinancials(businessId);
        return jdbc.queryForList("""
                SELECT s.name AS "supplierName", COUNT(*) AS bills, SUM(p.grand_total) AS billed,
                       SUM(p.amount_paid) AS paid, SUM(p.grand_total - p.amount_paid) AS outstanding,
                       MIN(p.purchase_date) AS "oldestBill"
                FROM do_purchases p JOIN do_suppliers s ON s.id = p.supplier_id
                WHERE p.business_id = ? AND p.status = 'RECORDED' AND p.payment_status <> 'PAID'
                GROUP BY s.name
                ORDER BY outstanding DESC
                """, businessId);
    }

    /** Current stock quantity and value at latest purchase price. */
    @GetMapping("/stock-valuation")
    @Transactional(readOnly = true)
    public List<Map<String, Object>> stockValuation(@PathVariable Long businessId) {
        access.requireFinancials(businessId);
        return jdbc.queryForList("""
                SELECT p.id, p.sku, p.name, COALESCE(c.name, '') AS category, p.unit,
                       COALESCE(SUM(m.quantity), 0) AS quantity, p.purchase_price AS "purchasePrice",
                       p.sale_price AS "salePrice",
                       ROUND(COALESCE(SUM(m.quantity), 0) * p.purchase_price, 2) AS "costValue",
                       ROUND(COALESCE(SUM(m.quantity), 0) * p.sale_price, 2) AS "saleValue",
                       p.low_stock_threshold AS "lowStockThreshold"
                FROM do_products p
                LEFT JOIN do_stock_movements m ON m.product_id = p.id AND m.business_id = p.business_id
                LEFT JOIN do_product_categories c ON c.id = p.category_id
                WHERE p.business_id = ? AND p.is_service = FALSE
                GROUP BY p.id, c.name
                ORDER BY p.name
                """, businessId);
    }

    /** Monthly sales register: invoices + manual sales vs expenses + purchases, by month. */
    /**
     * Management P&L: issued invoices less credit notes, recorded purchases and expenses.
     * Purchase bills are a cost proxy, not inventory-based cost of goods sold.
     */
    @GetMapping("/profit")
    @Transactional(readOnly = true)
    public Map<String, Object> profit(@PathVariable Long businessId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        access.requireFinancials(businessId);
        LocalDate[] r = range(from, to);
        Date df = Date.valueOf(r[0]), dt = Date.valueOf(r[1]);
        List<Map<String, Object>> monthly = jdbc.queryForList("""
                WITH months AS (
                  SELECT to_char(d, 'YYYY-MM') AS month
                  FROM generate_series(date_trunc('month', ?::date), date_trunc('month', ?::date), interval '1 month') d
                ),
                revenue AS (
                  SELECT to_char(invoice_date, 'YYYY-MM') AS month,
                         SUM(CASE WHEN invoice_type = 'CREDIT_NOTE' THEN -taxable_total ELSE taxable_total END) AS amount
                  FROM do_invoices
                  WHERE business_id = ? AND status = 'ISSUED' AND invoice_date BETWEEN ? AND ?
                  GROUP BY 1
                ),
                purchases AS (
                  SELECT to_char(purchase_date, 'YYYY-MM') AS month, SUM(taxable_total) AS amount
                  FROM do_purchases
                  WHERE business_id = ? AND status = 'RECORDED' AND purchase_date BETWEEN ? AND ?
                  GROUP BY 1
                ),
                expenses AS (
                  SELECT to_char(expense_date, 'YYYY-MM') AS month, SUM(amount) AS amount
                  FROM do_expenses
                  WHERE business_id = ? AND expense_date BETWEEN ? AND ?
                  GROUP BY 1
                )
                SELECT m.month, COALESCE(rv.amount, 0) AS revenue,
                       COALESCE(p.amount, 0) AS purchases, COALESCE(e.amount, 0) AS expenses,
                       COALESCE(rv.amount, 0) - COALESCE(p.amount, 0) - COALESCE(e.amount, 0) AS profit
                FROM months m
                LEFT JOIN revenue rv ON rv.month = m.month
                LEFT JOIN purchases p ON p.month = m.month
                LEFT JOIN expenses e ON e.month = m.month
                ORDER BY m.month
                """, df, dt, businessId, df, dt, businessId, df, dt, businessId, df, dt);
        BigDecimal revenue = BigDecimal.ZERO, purchaseTotal = BigDecimal.ZERO, expenseTotal = BigDecimal.ZERO;
        for (Map<String, Object> row : monthly) {
            revenue = revenue.add(asDecimal(row.get("revenue")));
            purchaseTotal = purchaseTotal.add(asDecimal(row.get("purchases")));
            expenseTotal = expenseTotal.add(asDecimal(row.get("expenses")));
        }
        Map<String, Object> totals = new LinkedHashMap<>();
        totals.put("revenue", revenue);
        totals.put("purchases", purchaseTotal);
        totals.put("expenses", expenseTotal);
        totals.put("profit", revenue.subtract(purchaseTotal).subtract(expenseTotal));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("from", r[0].toString()); out.put("to", r[1].toString());
        out.put("totals", totals); out.put("monthly", monthly);
        return out;
    }

    private static BigDecimal asDecimal(Object value) {
        if (value == null) return BigDecimal.ZERO;
        if (value instanceof BigDecimal decimal) return decimal;
        return new BigDecimal(value.toString());
    }

    @GetMapping("/monthly")
    @Transactional(readOnly = true)
    public List<Map<String, Object>> monthly(@PathVariable Long businessId,
                                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        access.requireFinancials(businessId);
        LocalDate t = to != null ? to : BusinessDates.today();
        LocalDate f = from != null ? from : t.withDayOfMonth(1).minusMonths(11);
        if (f.isAfter(t) || f.plusYears(2).isBefore(t)) throw ApiException.badRequest("Invalid date range (max 2 years)");
        Date df = Date.valueOf(f), dt = Date.valueOf(t);
        return jdbc.queryForList("""
                WITH months AS (
                  SELECT to_char(d, 'YYYY-MM') AS month
                  FROM generate_series(date_trunc('month', ?::date), date_trunc('month', ?::date), interval '1 month') d
                ),
                inv AS (SELECT to_char(invoice_date, 'YYYY-MM') AS month,
                               SUM(CASE WHEN invoice_type = 'CREDIT_NOTE' THEN -taxable_total ELSE taxable_total END) AS v
                        FROM do_invoices WHERE business_id = ? AND status = 'ISSUED' AND invoice_date BETWEEN ? AND ? GROUP BY 1),
                sal AS (SELECT to_char(sale_date, 'YYYY-MM') AS month, SUM(amount) AS v
                        FROM do_sales WHERE business_id = ? AND sale_date BETWEEN ? AND ? GROUP BY 1),
                exp AS (SELECT to_char(expense_date, 'YYYY-MM') AS month, SUM(amount) AS v
                        FROM do_expenses WHERE business_id = ? AND expense_date BETWEEN ? AND ? GROUP BY 1),
                pur AS (SELECT to_char(purchase_date, 'YYYY-MM') AS month, SUM(taxable_total) AS v
                        FROM do_purchases WHERE business_id = ? AND status = 'RECORDED' AND purchase_date BETWEEN ? AND ? GROUP BY 1)
                SELECT m.month,
                       COALESCE(inv.v, 0) AS "invoiceSales", COALESCE(sal.v, 0) AS "counterSales",
                       COALESCE(pur.v, 0) AS purchases, COALESCE(exp.v, 0) AS expenses
                FROM months m
                LEFT JOIN inv ON inv.month = m.month LEFT JOIN sal ON sal.month = m.month
                LEFT JOIN exp ON exp.month = m.month LEFT JOIN pur ON pur.month = m.month
                ORDER BY m.month
                """, df, dt, businessId, df, dt, businessId, df, dt, businessId, df, dt, businessId, df, dt);
    }

    private static LocalDate[] range(LocalDate from, LocalDate to) {
        LocalDate t = to != null ? to : BusinessDates.today();
        LocalDate f = from != null ? from : t.withDayOfMonth(1);
        if (f.isAfter(t)) throw ApiException.badRequest("'from' must be on or before 'to'");
        if (f.plusYears(1).isBefore(t)) throw ApiException.badRequest("Date range cannot exceed one year");
        return new LocalDate[]{f, t};
    }
}
