package work.digitaloffice.invoice;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import work.digitaloffice.invoice.CreditNoteCalculator.LineAmounts;

class CreditNoteCalculatorTest {

    private static BigDecimal bd(String s) {
        return new BigDecimal(s);
    }

    /** 3 x 100.00, 18% intra: taxable 300, CGST 27, SGST 27, total 354. */
    private static LineAmounts line3() {
        return new LineAmounts(bd("3"), bd("0.00"), bd("300.00"), bd("27.00"), bd("27.00"), bd("0.00"), bd("354.00"));
    }

    @Test
    void partialCreditIsProportional() {
        LineAmounts c = CreditNoteCalculator.credit(line3(), line3(), bd("1"));
        assertThat(c.quantity()).isEqualByComparingTo("1");
        assertThat(c.taxable()).isEqualByComparingTo("100.00");
        assertThat(c.cgst()).isEqualByComparingTo("9.00");
        assertThat(c.sgst()).isEqualByComparingTo("9.00");
        assertThat(c.total()).isEqualByComparingTo("118.00");
    }

    @Test
    void creditsInThreeStepsAddUpExactlyToTheOriginal() {
        // 1 x 100.00 at 18% split into thirds: 33.33 + 33.33 + remainder 33.34
        LineAmounts orig = new LineAmounts(bd("3"), bd("0.00"), bd("100.00"), bd("9.00"), bd("9.00"), bd("0.00"), bd("118.00"));
        LineAmounts remaining = orig;
        LineAmounts sum = LineAmounts.zero();
        for (int i = 0; i < 3; i++) {
            LineAmounts c = CreditNoteCalculator.credit(orig, remaining, bd("1"));
            remaining = remaining.minus(c);
            sum = new LineAmounts(sum.quantity().add(c.quantity()), sum.discount().add(c.discount()),
                    sum.taxable().add(c.taxable()), sum.cgst().add(c.cgst()), sum.sgst().add(c.sgst()),
                    sum.igst().add(c.igst()), sum.total().add(c.total()));
        }
        assertThat(sum.quantity()).isEqualByComparingTo("3");
        assertThat(sum.taxable()).isEqualByComparingTo("100.00");
        assertThat(sum.cgst()).isEqualByComparingTo("9.00");
        assertThat(sum.sgst()).isEqualByComparingTo("9.00");
        assertThat(sum.total()).isEqualByComparingTo("118.00");
        assertThat(remaining.total()).isEqualByComparingTo("0");
        assertThat(remaining.quantity()).isEqualByComparingTo("0");
    }

    @Test
    void lastCreditTakesExactRemainder() {
        LineAmounts remaining = new LineAmounts(bd("1"), bd("0.00"), bd("33.34"), bd("3.00"), bd("3.00"), bd("0.00"), bd("39.34"));
        LineAmounts c = CreditNoteCalculator.credit(line3(), remaining, bd("1"));
        assertThat(c).isEqualTo(remaining);
    }

    @Test
    void rejectsOverCredit() {
        LineAmounts remaining = new LineAmounts(bd("1"), bd("0.00"), bd("100.00"), bd("9.00"), bd("9.00"), bd("0.00"), bd("118.00"));
        assertThatThrownBy(() -> CreditNoteCalculator.credit(line3(), remaining, bd("2")))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("more than the remaining");
    }

    @Test
    void rejectsZeroOrNegativeQuantity() {
        assertThatThrownBy(() -> CreditNoteCalculator.credit(line3(), line3(), bd("0")))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> CreditNoteCalculator.credit(line3(), line3(), bd("-1")))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> CreditNoteCalculator.credit(line3(), line3(), null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void fractionalQuantityWorks() {
        LineAmounts c = CreditNoteCalculator.credit(line3(), line3(), bd("1.5"));
        assertThat(c.taxable()).isEqualByComparingTo("150.00");
        assertThat(c.total()).isEqualByComparingTo("177.00");
    }
}
