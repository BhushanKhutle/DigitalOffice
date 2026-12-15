package work.digitaloffice.common;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.business.BusinessUser;

/**
 * Reverses a wrongly recorded payment (customer invoice payment, supplier payment, salary payment).
 *
 * Rules: OWNER/ADMIN only; mandatory reason (5-500 characters); the payment row is kept and marked reversed
 * (never deleted); the document row is locked (SELECT ... FOR UPDATE) so two reversals cannot race;
 * a payment can be reversed once; amount_paid and the payment status are recalculated; audit log entry.
 */
@Service
public class PaymentReversalService {

    private final JdbcTemplate jdbc;
    private final BusinessAccessService access;
    private final AuditService audit;

    public PaymentReversalService(JdbcTemplate jdbc, BusinessAccessService access, AuditService audit) {
        this.jdbc = jdbc;
        this.access = access;
        this.audit = audit;
    }

    public static String checkReason(String reason) {
        String r = reason == null ? "" : reason.trim();
        if (r.length() < 5) throw ApiException.badRequest("Please give a reason (at least 5 characters)");
        if (r.length() > 500) throw ApiException.badRequest("Reason is too long (max 500 characters)");
        return r;
    }

    /** Status after a change of the paid amount. `credited` only applies to invoices. */
    public static String paymentStatus(BigDecimal grand, BigDecimal paid, BigDecimal credited) {
        if (paid.signum() <= 0) return "UNPAID";
        return paid.add(credited).compareTo(grand) >= 0 ? "PAID" : "PARTIAL";
    }

    // ---------------------------------------------------------------- invoices

    @Transactional
    public void reverseInvoicePayment(Long businessId, Long invoiceId, Long paymentId, String rawReason) {
        BusinessUser me = access.requireManager(businessId);
        String reason = checkReason(rawReason);
        List<Map<String, Object>> inv = jdbc.queryForList("""
                SELECT id, invoice_number, invoice_type, status, grand_total, amount_paid, credited_total
                FROM do_invoices WHERE id = ? AND business_id = ? FOR UPDATE
                """, invoiceId, businessId);
        if (inv.isEmpty()) throw ApiException.notFound("Invoice");
        Map<String, Object> i = inv.get(0);
        BigDecimal amount = lockPayment("do_invoice_payments", "invoice_id", invoiceId, paymentId);
        BigDecimal paid = ((BigDecimal) i.get("amount_paid")).subtract(amount).max(BigDecimal.ZERO);
        String status = TAX_INVOICE.equals(i.get("invoice_type"))
                ? paymentStatus((BigDecimal) i.get("grand_total"), paid, (BigDecimal) i.get("credited_total")) : "NA";
        markReversed("do_invoice_payments", paymentId, me.getUserId(), reason);
        jdbc.update("UPDATE do_invoices SET amount_paid = ?, payment_status = ?, updated_at = now() WHERE id = ?",
                paid, status, invoiceId);
        audit.log(businessId, me.getUserId(), "INVOICE", invoiceId, "PAYMENT_REVERSED",
                Map.of("number", i.get("invoice_number"), "paymentId", paymentId, "amount", amount, "reason", reason));
    }

    private static final String TAX_INVOICE = "TAX_INVOICE";

    // ---------------------------------------------------------------- purchases

    @Transactional
    public void reverseSupplierPayment(Long businessId, Long purchaseId, Long paymentId, String rawReason) {
        BusinessUser me = access.requireManager(businessId);
        access.requireFinancials(businessId);
        String reason = checkReason(rawReason);
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT id, grand_total, amount_paid FROM do_purchases WHERE id = ? AND business_id = ? FOR UPDATE
                """, purchaseId, businessId);
        if (rows.isEmpty()) throw ApiException.notFound("Purchase");
        Map<String, Object> p = rows.get(0);
        BigDecimal amount = lockPayment("do_supplier_payments", "purchase_id", purchaseId, paymentId);
        BigDecimal paid = ((BigDecimal) p.get("amount_paid")).subtract(amount).max(BigDecimal.ZERO);
        markReversed("do_supplier_payments", paymentId, me.getUserId(), reason);
        jdbc.update("UPDATE do_purchases SET amount_paid = ?, payment_status = ?, updated_at = now() WHERE id = ?",
                paid, paymentStatus((BigDecimal) p.get("grand_total"), paid, BigDecimal.ZERO), purchaseId);
        audit.log(businessId, me.getUserId(), "PURCHASE", purchaseId, "PAYMENT_REVERSED",
                Map.of("paymentId", paymentId, "amount", amount, "reason", reason));
    }

    // ---------------------------------------------------------------- salary

    @Transactional
    public void reverseSalaryPayment(Long businessId, Long salaryId, Long paymentId, String rawReason) {
        BusinessUser me = access.requireManager(businessId);
        String reason = checkReason(rawReason);
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT id, net_amount, amount_paid FROM do_salary_records WHERE id = ? AND business_id = ? FOR UPDATE
                """, salaryId, businessId);
        if (rows.isEmpty()) throw ApiException.notFound("Salary record");
        Map<String, Object> s = rows.get(0);
        BigDecimal amount = lockPayment("do_salary_payments", "salary_record_id", salaryId, paymentId);
        BigDecimal paid = ((BigDecimal) s.get("amount_paid")).subtract(amount).max(BigDecimal.ZERO);
        markReversed("do_salary_payments", paymentId, me.getUserId(), reason);
        jdbc.update("UPDATE do_salary_records SET amount_paid = ?, status = ?, updated_at = now() WHERE id = ?",
                paid, paymentStatus((BigDecimal) s.get("net_amount"), paid, BigDecimal.ZERO), salaryId);
        audit.log(businessId, me.getUserId(), "SALARY", salaryId, "PAYMENT_REVERSED",
                Map.of("paymentId", paymentId, "amount", amount, "reason", reason));
    }

    // ---------------------------------------------------------------- helpers

    /** Locks the payment row; 404 if it does not belong to the document, 409 if already reversed. Returns its amount. */
    private BigDecimal lockPayment(String table, String parentColumn, Long parentId, Long paymentId) {
        // table / column names are constants from this class, never user input
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT amount, reversed_at FROM " + table + " WHERE id = ? AND " + parentColumn + " = ? FOR UPDATE",
                paymentId, parentId);
        if (rows.isEmpty()) throw ApiException.notFound("Payment");
        if (rows.get(0).get("reversed_at") != null) throw ApiException.conflict("This payment has already been reversed");
        return (BigDecimal) rows.get(0).get("amount");
    }

    private void markReversed(String table, Long paymentId, Long userId, String reason) {
        jdbc.update("UPDATE " + table + " SET reversed_at = now(), reversed_by = ?, reversal_reason = ? WHERE id = ?",
                userId, reason, paymentId);
    }

    /** Payment rows of one document, newest last, including reversed ones (with who reversed them). */
    public List<Map<String, Object>> list(String table, String parentColumn, Long parentId) {
        return jdbc.queryForList("SELECT p.id, p.amount, p.paid_on AS \"paidOn\", p.mode, p.reference, "
                + "p.reversed_at AS \"reversedAt\", p.reversal_reason AS \"reversalReason\", u.display_name AS \"reversedBy\" "
                + "FROM " + table + " p LEFT JOIN do_users u ON u.id = p.reversed_by "
                + "WHERE p." + parentColumn + " = ? ORDER BY p.paid_on, p.id", parentId);
    }

    /** Body of every "reverse payment" request. */
    public record ReverseRequest(@jakarta.validation.constraints.NotBlank
                                 @jakarta.validation.constraints.Size(max = 500) String reason) {}
}
