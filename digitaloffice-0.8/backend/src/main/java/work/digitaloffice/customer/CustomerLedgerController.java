package work.digitaloffice.customer;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.util.ArrayList;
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
 * Customer ledger / statement of account. Read-only, built from existing data:
 * issued tax invoices (debit), issued credit notes (credit) and invoice payments (credit).
 * Cancelled documents are excluded. Visible to every member (like payment reminders): staff collect payments.
 */
@RestController
@RequestMapping("/api/businesses/{businessId}/customers")
public class CustomerLedgerController {

    private final JdbcTemplate jdbc;
    private final BusinessAccessService access;
    private final CustomerRepository customers;

    public CustomerLedgerController(JdbcTemplate jdbc, BusinessAccessService access, CustomerRepository customers) {
        this.jdbc = jdbc;
        this.access = access;
        this.customers = customers;
    }

    /** Balance per customer (for the customer list). Same rule as receivables: total - paid - credited. */
    @GetMapping("/balances")
    @Transactional(readOnly = true)
    public List<Map<String, Object>> balances(@PathVariable Long businessId) {
        access.require(businessId);
        return jdbc.queryForList("""
                SELECT customer_id AS "customerId",
                       COALESCE(SUM(grand_total - amount_paid - credited_total), 0) AS balance,
                       COUNT(*) FILTER (WHERE grand_total - amount_paid - credited_total > 0) AS "openInvoices"
                FROM do_invoices
                WHERE business_id = ? AND customer_id IS NOT NULL AND invoice_type = 'TAX_INVOICE' AND status = 'ISSUED'
                GROUP BY customer_id
                """, businessId);
    }

    /**
     * Statement for one customer. Default period: start of the current Indian financial year (1 April) to today.
     * Entries before `from` are summed into the opening balance.
     */
    @GetMapping("/{customerId}/ledger")
    @Transactional(readOnly = true)
    public Map<String, Object> ledger(@PathVariable Long businessId, @PathVariable Long customerId,
                                      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        access.require(businessId);
        Customer c = customers.findByIdAndBusinessId(customerId, businessId).orElseThrow(() -> ApiException.notFound("Customer"));
        LocalDate t = to != null ? to : BusinessDates.today();
        LocalDate f = from != null ? from : financialYearStart(t);
        if (f.isAfter(t)) throw ApiException.badRequest("'from' must be on or before 'to'");
        if (f.plusYears(5).isBefore(t)) throw ApiException.badRequest("Date range cannot exceed 5 years");

        List<LedgerCalculator.Entry> entries = new ArrayList<>();
        Date upTo = Date.valueOf(t);
        // Invoices (debit) and credit notes (credit). Credit notes carry customer_id from the original invoice.
        jdbc.query("""
                SELECT i.id, i.invoice_type, i.invoice_number, i.invoice_date, i.grand_total, i.due_date,
                       o.invoice_number AS original_number, i.credit_reason
                FROM do_invoices i LEFT JOIN do_invoices o ON o.id = i.original_invoice_id
                WHERE i.business_id = ? AND i.customer_id = ? AND i.status = 'ISSUED' AND i.invoice_date <= ?
                """, rs -> {
            boolean cn = "CREDIT_NOTE".equals(rs.getString("invoice_type"));
            BigDecimal amt = rs.getBigDecimal("grand_total");
            String details;
            if (cn) {
                String orig = rs.getString("original_number");
                String reason = rs.getString("credit_reason");
                details = (orig != null ? "Against " + orig : "Credit note") + (reason != null ? " - " + reason : "");
            } else {
                Date due = rs.getDate("due_date");
                details = due != null ? "Due " + due.toLocalDate() : "";
            }
            entries.add(new LedgerCalculator.Entry(rs.getDate("invoice_date").toLocalDate(),
                    cn ? LedgerCalculator.CREDIT_NOTE : LedgerCalculator.INVOICE, rs.getLong("id"), rs.getLong("id"),
                    rs.getString("invoice_number"), details, cn ? null : amt, cn ? amt : null));
        }, businessId, customerId, upTo);
        // Payments on this customer's (issued) invoices.
        jdbc.query("""
                SELECT p.id, p.paid_on, p.amount, p.mode, p.reference, i.id AS invoice_id, i.invoice_number
                FROM do_invoice_payments p JOIN do_invoices i ON i.id = p.invoice_id
                WHERE i.business_id = ? AND i.customer_id = ? AND i.status = 'ISSUED' AND p.paid_on <= ?
                  AND p.reversed_at IS NULL
                """, rs -> {
            String ref = rs.getString("reference");
            entries.add(new LedgerCalculator.Entry(rs.getDate("paid_on").toLocalDate(), LedgerCalculator.PAYMENT,
                    rs.getLong("id"), rs.getLong("invoice_id"), rs.getString("invoice_number"),
                    rs.getString("mode") + (ref != null && !ref.isBlank() ? ", ref " + ref : ""), null, rs.getBigDecimal("amount")));
        }, businessId, customerId, upTo);

        LedgerCalculator.Statement s = LedgerCalculator.statement(entries, f, t);

        Map<String, Object> customer = new LinkedHashMap<>();
        customer.put("id", c.getId());
        customer.put("name", c.getName());
        customer.put("gstin", c.getGstin());
        customer.put("phone", c.getPhone());
        customer.put("email", c.getEmail());
        customer.put("billingAddress", c.getBillingAddress());
        customer.put("stateCode", c.getStateCode());

        // Outstanding today on open invoices (independent of the period) = what the customer must still pay.
        BigDecimal outstanding = jdbc.queryForObject("""
                SELECT COALESCE(SUM(grand_total - amount_paid - credited_total), 0) FROM do_invoices
                WHERE business_id = ? AND customer_id = ? AND invoice_type = 'TAX_INVOICE' AND status = 'ISSUED'
                """, BigDecimal.class, businessId, customerId);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("customer", customer);
        out.put("from", f.toString());
        out.put("to", t.toString());
        out.put("opening", s.opening());
        out.put("totalDebit", s.totalDebit());
        out.put("totalCredit", s.totalCredit());
        out.put("closing", s.closing());
        out.put("outstanding", outstanding);
        out.put("lines", s.lines());
        return out;
    }

    static LocalDate financialYearStart(LocalDate d) {
        int year = d.getMonthValue() >= 4 ? d.getYear() : d.getYear() - 1;
        return LocalDate.of(year, 4, 1);
    }
}
