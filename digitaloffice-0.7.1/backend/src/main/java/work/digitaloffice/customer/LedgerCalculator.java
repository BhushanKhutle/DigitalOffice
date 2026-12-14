package work.digitaloffice.customer;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Pure ledger arithmetic (unit-tested). Debit = amount the customer owes more (invoice);
 * credit = amount that reduces it (payment, credit note). Balance = running debit - credit.
 *
 * Same-day order: invoices first, then credit notes, then payments, each by document id, so a statement
 * never shows a payment before the invoice it pays.
 */
public final class LedgerCalculator {

    public static final String INVOICE = "INVOICE";
    public static final String CREDIT_NOTE = "CREDIT_NOTE";
    public static final String PAYMENT = "PAYMENT";

    private LedgerCalculator() {}

    /** One movement before the balance is calculated. */
    public record Entry(LocalDate date, String type, long sortId, Long documentId, String reference, String details,
                        BigDecimal debit, BigDecimal credit) {}

    public record Line(LocalDate date, String type, Long documentId, String reference, String details,
                       BigDecimal debit, BigDecimal credit, BigDecimal balance) {}

    public record Statement(BigDecimal opening, List<Line> lines, BigDecimal totalDebit, BigDecimal totalCredit,
                            BigDecimal closing) {}

    static int typeOrder(String type) {
        return switch (type) {
            case INVOICE -> 0;
            case CREDIT_NOTE -> 1;
            default -> 2;
        };
    }

    public static final Comparator<Entry> ORDER = Comparator.comparing(Entry::date)
            .thenComparingInt(e -> typeOrder(e.type()))
            .thenComparingLong(Entry::sortId);

    /**
     * @param all every entry of the customer (any date, any order)
     * @param from first day of the statement (entries before it form the opening balance); null = everything
     * @param to   last day (entries after it are ignored); null = no limit
     */
    public static Statement statement(List<Entry> all, LocalDate from, LocalDate to) {
        List<Entry> sorted = new ArrayList<>(all);
        sorted.sort(ORDER);
        BigDecimal opening = BigDecimal.ZERO.setScale(2);
        BigDecimal debit = BigDecimal.ZERO.setScale(2);
        BigDecimal credit = BigDecimal.ZERO.setScale(2);
        List<Line> lines = new ArrayList<>();
        BigDecimal bal = null;
        for (Entry e : sorted) {
            BigDecimal d = nz(e.debit());
            BigDecimal c = nz(e.credit());
            if (to != null && e.date().isAfter(to)) continue;
            if (from != null && e.date().isBefore(from)) {
                opening = opening.add(d).subtract(c);
                continue;
            }
            if (bal == null) bal = opening;
            bal = bal.add(d).subtract(c);
            debit = debit.add(d);
            credit = credit.add(c);
            lines.add(new Line(e.date(), e.type(), e.documentId(), e.reference(), e.details(), d, c, bal));
        }
        BigDecimal closing = opening.add(debit).subtract(credit);
        return new Statement(opening, lines, debit, credit, closing);
    }

    private static BigDecimal nz(BigDecimal v) {
        return v == null ? BigDecimal.ZERO.setScale(2) : v.setScale(2, java.math.RoundingMode.HALF_UP);
    }
}
