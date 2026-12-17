package work.digitaloffice.pos;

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

/** Read-only POS reports using the existing checkout, payment and shift ledger. */
@RestController
@RequestMapping("/api/businesses/{businessId}/pos/reports")
public class PosReportController {
    private final JdbcTemplate jdbc;
    private final BusinessAccessService access;

    public PosReportController(JdbcTemplate jdbc, BusinessAccessService access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Map<String, Object> report(
            @PathVariable Long businessId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        access.requirePermission(businessId, "POS_REPORTS");
        LocalDate end = to != null ? to : BusinessDates.today();
        LocalDate start = from != null ? from : end.withDayOfMonth(1);
        if (start.isAfter(end)) throw ApiException.badRequest("'from' must be on or before 'to'");
        if (start.plusYears(1).isBefore(end)) throw ApiException.badRequest("Date range cannot exceed one year");
        Date df = Date.valueOf(start);
        Date dt = Date.valueOf(end);

        Map<String, Object> summary = jdbc.queryForMap("""
                SELECT
                  (SELECT COUNT(*) FROM do_pos_checkouts c
                   WHERE c.business_id = ? AND c.created_at::date BETWEEN ? AND ?) AS "checkoutCount",
                  (SELECT COALESCE(SUM(i.grand_total), 0) FROM do_pos_checkouts c
                   JOIN do_invoices i ON i.id = c.invoice_id AND i.business_id = c.business_id
                   WHERE c.business_id = ? AND c.created_at::date BETWEEN ? AND ?
                     AND i.status <> 'CANCELLED') AS "grossSales",
                  (SELECT COALESCE(SUM(p.amount), 0) FROM do_pos_checkouts c
                   JOIN do_invoices i ON i.id = c.invoice_id AND i.business_id = c.business_id AND i.status <> 'CANCELLED'
                   JOIN do_invoice_payments p ON p.invoice_id = i.id AND p.reversed_at IS NULL
                   WHERE c.business_id = ? AND c.created_at::date BETWEEN ? AND ? AND UPPER(p.mode) = 'CASH') AS cash,
                  (SELECT COALESCE(SUM(p.amount), 0) FROM do_pos_checkouts c
                   JOIN do_invoices i ON i.id = c.invoice_id AND i.business_id = c.business_id AND i.status <> 'CANCELLED'
                   JOIN do_invoice_payments p ON p.invoice_id = i.id AND p.reversed_at IS NULL
                   WHERE c.business_id = ? AND c.created_at::date BETWEEN ? AND ? AND UPPER(p.mode) = 'UPI') AS upi,
                  (SELECT COALESCE(SUM(p.amount), 0) FROM do_pos_checkouts c
                   JOIN do_invoices i ON i.id = c.invoice_id AND i.business_id = c.business_id AND i.status <> 'CANCELLED'
                   JOIN do_invoice_payments p ON p.invoice_id = i.id AND p.reversed_at IS NULL
                   WHERE c.business_id = ? AND c.created_at::date BETWEEN ? AND ? AND UPPER(p.mode) = 'CARD') AS card,
                  (SELECT COALESCE(SUM(p.amount), 0) FROM do_pos_checkouts c
                   JOIN do_invoices i ON i.id = c.invoice_id AND i.business_id = c.business_id AND i.status <> 'CANCELLED'
                   JOIN do_invoice_payments p ON p.invoice_id = i.id AND p.reversed_at IS NULL
                   WHERE c.business_id = ? AND c.created_at::date BETWEEN ? AND ?
                     AND UPPER(p.mode) NOT IN ('CASH','UPI','CARD')) AS other,
                  (SELECT COALESCE(SUM(c.change_due), 0) FROM do_pos_checkouts c
                   JOIN do_invoices i ON i.id = c.invoice_id AND i.business_id = c.business_id
                   WHERE c.business_id = ? AND c.created_at::date BETWEEN ? AND ?
                     AND i.status <> 'CANCELLED') AS "changeGiven",
                  (SELECT COUNT(*) FROM do_pos_shifts s
                   WHERE s.business_id = ? AND s.opened_at::date BETWEEN ? AND ?) AS "shiftCount",
                  (SELECT COALESCE(SUM(s.cash_variance), 0) FROM do_pos_shifts s
                   WHERE s.business_id = ? AND s.status = 'CLOSED' AND s.closed_at::date BETWEEN ? AND ?) AS "cashVariance"
                """, businessId, df, dt, businessId, df, dt, businessId, df, dt, businessId, df, dt, businessId, df, dt, businessId, df, dt, businessId, df, dt, businessId, df, dt, businessId, df, dt);

        List<Map<String, Object>> payments = jdbc.queryForList("""
                SELECT UPPER(p.mode) AS mode, COALESCE(SUM(p.amount), 0) AS amount, COUNT(*) AS transactions
                FROM do_pos_checkouts c
                JOIN do_invoices i ON i.id = c.invoice_id AND i.business_id = c.business_id AND i.status <> 'CANCELLED'
                   JOIN do_invoice_payments p ON p.invoice_id = i.id AND p.reversed_at IS NULL
                WHERE c.business_id = ? AND c.created_at::date BETWEEN ? AND ?
                GROUP BY UPPER(p.mode) ORDER BY UPPER(p.mode)
                """, businessId, df, dt);

        List<Map<String, Object>> shifts = jdbc.queryForList("""
                SELECT s.id, t.name AS "terminalName", COALESCE(u.display_name, 'Unknown') AS "cashierName",
                       s.opened_at AS "openedAt", s.closed_at AS "closedAt", s.status,
                       s.opening_cash AS "openingCash", s.expected_closing_cash AS "expectedClosingCash",
                       s.closing_cash AS "closingCash", s.cash_variance AS "cashVariance",
                       COALESCE(x.checkout_count, 0) AS "checkoutCount", COALESCE(x.sales, 0) AS sales,
                       COALESCE(x.change_given, 0) AS "changeGiven"
                FROM do_pos_shifts s
                JOIN do_pos_terminals t ON t.id = s.terminal_id AND t.business_id = s.business_id
                LEFT JOIN do_users u ON u.id = s.opened_by
                LEFT JOIN (
                  SELECT c.shift_id, COUNT(*) AS checkout_count, SUM(i.grand_total) AS sales,
                         SUM(COALESCE(c.change_due, 0)) AS change_given
                  FROM do_pos_checkouts c JOIN do_invoices i ON i.id = c.invoice_id AND i.business_id = c.business_id
                  WHERE c.business_id = ? AND i.status <> 'CANCELLED' GROUP BY c.shift_id
                ) x ON x.shift_id = s.id
                WHERE s.business_id = ? AND s.opened_at::date BETWEEN ? AND ?
                ORDER BY s.opened_at DESC, s.id DESC
                """, businessId, businessId, df, dt);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("from", start.toString());
        out.put("to", end.toString());
        out.put("summary", summary);
        out.put("payments", payments);
        out.put("shifts", shifts);
        return out;
    }
}
