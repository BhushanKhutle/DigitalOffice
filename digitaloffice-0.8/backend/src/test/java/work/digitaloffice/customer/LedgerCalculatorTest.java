package work.digitaloffice.customer;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import work.digitaloffice.customer.LedgerCalculator.Entry;

class LedgerCalculatorTest {

    private static Entry inv(String date, long id, String amt) {
        return new Entry(LocalDate.parse(date), LedgerCalculator.INVOICE, id, id, "INV-" + id, "", new BigDecimal(amt), null);
    }

    private static Entry pay(String date, long id, String amt) {
        return new Entry(LocalDate.parse(date), LedgerCalculator.PAYMENT, id, 1L, "INV-1", "UPI", null, new BigDecimal(amt));
    }

    private static Entry cn(String date, long id, String amt) {
        return new Entry(LocalDate.parse(date), LedgerCalculator.CREDIT_NOTE, id, id, "CN-" + id, "", null, new BigDecimal(amt));
    }

    @Test
    void runningBalanceAndTotals() {
        var s = LedgerCalculator.statement(List.of(inv("2026-12-05", 1, "11800"), cn("2026-12-08", 2, "1180"), pay("2026-12-10", 5, "5000")),
                null, null);
        assertThat(s.opening()).isEqualByComparingTo("0");
        assertThat(s.lines()).extracting(l -> l.balance().toPlainString()).containsExactly("11800.00", "10620.00", "5620.00");
        assertThat(s.totalDebit()).isEqualByComparingTo("11800");
        assertThat(s.totalCredit()).isEqualByComparingTo("6180");
        assertThat(s.closing()).isEqualByComparingTo("5620");
    }

    @Test
    void entriesBeforeFromBecomeOpeningBalanceAndAfterToAreIgnored() {
        var all = List.of(inv("2026-03-20", 1, "10000"), pay("2026-03-25", 7, "4000"),
                inv("2026-04-05", 2, "2000"), pay("2026-04-30", 8, "1000"), inv("2026-05-02", 3, "999"));
        var s = LedgerCalculator.statement(all, LocalDate.parse("2026-04-01"), LocalDate.parse("2026-04-30"));
        assertThat(s.opening()).isEqualByComparingTo("6000");
        assertThat(s.lines()).hasSize(2);
        assertThat(s.lines().get(0).balance()).isEqualByComparingTo("8000");
        assertThat(s.closing()).isEqualByComparingTo("7000");
        // closing = opening + debit - credit
        assertThat(s.closing()).isEqualByComparingTo(s.opening().add(s.totalDebit()).subtract(s.totalCredit()));
    }

    @Test
    void sameDayInvoiceComesBeforeCreditNoteAndPayment() {
        var s = LedgerCalculator.statement(List.of(pay("2026-12-01", 1, "500"), cn("2026-12-01", 9, "100"), inv("2026-12-01", 3, "1000")),
                null, null);
        assertThat(s.lines()).extracting(LedgerCalculator.Line::type)
                .containsExactly(LedgerCalculator.INVOICE, LedgerCalculator.CREDIT_NOTE, LedgerCalculator.PAYMENT);
        assertThat(s.lines()).extracting(l -> l.balance().toPlainString()).containsExactly("1000.00", "900.00", "400.00");
    }

    @Test
    void emptyLedger() {
        var s = LedgerCalculator.statement(List.of(), LocalDate.parse("2026-04-01"), LocalDate.parse("2026-12-14"));
        assertThat(s.lines()).isEmpty();
        assertThat(s.closing()).isEqualByComparingTo("0");
    }

    @Test
    void openingOnlyWhenNothingInPeriod() {
        var s = LedgerCalculator.statement(List.of(inv("2026-01-10", 1, "2500")), LocalDate.parse("2026-04-01"), null);
        assertThat(s.opening()).isEqualByComparingTo("2500");
        assertThat(s.lines()).isEmpty();
        assertThat(s.closing()).isEqualByComparingTo("2500");
    }

    @Test
    void financialYearStartsOnFirstApril() {
        assertThat(CustomerLedgerController.financialYearStart(LocalDate.parse("2026-12-14"))).isEqualTo(LocalDate.parse("2026-04-01"));
        assertThat(CustomerLedgerController.financialYearStart(LocalDate.parse("2027-03-31"))).isEqualTo(LocalDate.parse("2026-04-01"));
        assertThat(CustomerLedgerController.financialYearStart(LocalDate.parse("2027-04-01"))).isEqualTo(LocalDate.parse("2027-04-01"));
    }
}
