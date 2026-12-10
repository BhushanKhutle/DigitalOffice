package work.digitaloffice.invoice;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

class GstCalculatorTest {

    private static BigDecimal bd(String s) {
        return new BigDecimal(s);
    }

    @Test
    void intraStateSplitsIntoCgstAndSgst() {
        var r = GstCalculator.line(new GstCalculator.LineInput(bd("2"), bd("500"), bd("100"), bd("18")), true);
        assertThat(r.taxable()).isEqualByComparingTo("900");
        assertThat(r.cgst()).isEqualByComparingTo("81");
        assertThat(r.sgst()).isEqualByComparingTo("81");
        assertThat(r.igst()).isEqualByComparingTo("0");
        assertThat(r.total()).isEqualByComparingTo("1062");
    }

    @Test
    void interStateUsesIgst() {
        var r = GstCalculator.line(new GstCalculator.LineInput(bd("1"), bd("1000"), null, bd("12")), false);
        assertThat(r.igst()).isEqualByComparingTo("120");
        assertThat(r.cgst()).isEqualByComparingTo("0");
    }

    @Test
    void grandTotalRoundsToNearestRupee() {
        var a = GstCalculator.line(new GstCalculator.LineInput(bd("3"), bd("33.33"), null, bd("5")), true);
        var t = GstCalculator.totals(List.of(a));
        // taxable 99.99, cgst 2.50, sgst 2.50 -> 104.99 -> 105.00
        assertThat(t.grandTotal()).isEqualByComparingTo("105.00");
        assertThat(t.roundOff()).isEqualByComparingTo("0.01");
    }

    @Test
    void percentDiscountIsRoundedToPaise() {
        // 3 x 333.33 = 999.99; 7.5% = 74.99925 -> 75.00
        assertThat(GstCalculator.percentDiscount(bd("3"), bd("333.33"), bd("7.5"))).isEqualByComparingTo("75.00");
        // 2 x 1850 = 3700; 5% = 185
        assertThat(GstCalculator.percentDiscount(bd("2"), bd("1850"), bd("5"))).isEqualByComparingTo("185.00");
        assertThat(GstCalculator.percentDiscount(bd("1"), bd("100"), bd("100"))).isEqualByComparingTo("100.00");
    }

    @Test
    void discountCannotExceedLineAmount() {
        assertThatThrownBy(() -> GstCalculator.line(
                new GstCalculator.LineInput(bd("1"), bd("10"), bd("11"), bd("18")), true))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void fiscalYearFollowsAprilToMarch() {
        assertThat(DocumentNumberService.fiscalYear(LocalDate.of(2026, 3, 31))).isEqualTo("25-26");
        assertThat(DocumentNumberService.fiscalYear(LocalDate.of(2026, 4, 1))).isEqualTo("26-27");
        assertThat(DocumentNumberService.fiscalYear(LocalDate.of(2099, 12, 1))).isEqualTo("99-00");
    }
}
