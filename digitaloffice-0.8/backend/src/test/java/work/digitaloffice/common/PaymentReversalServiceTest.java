package work.digitaloffice.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class PaymentReversalServiceTest {

    private static BigDecimal bd(String s) {
        return new BigDecimal(s);
    }

    @Test
    void statusAfterReversal() {
        assertThat(PaymentReversalService.paymentStatus(bd("1180"), bd("0"), bd("0"))).isEqualTo("UNPAID");
        assertThat(PaymentReversalService.paymentStatus(bd("1180"), bd("500"), bd("0"))).isEqualTo("PARTIAL");
        assertThat(PaymentReversalService.paymentStatus(bd("1180"), bd("1180"), bd("0"))).isEqualTo("PAID");
        // credit notes count towards "nothing left to collect"
        assertThat(PaymentReversalService.paymentStatus(bd("3540"), bd("2360"), bd("1180"))).isEqualTo("PAID");
        assertThat(PaymentReversalService.paymentStatus(bd("3540"), bd("1000"), bd("1180"))).isEqualTo("PARTIAL");
        // fully credited but nothing paid stays UNPAID (outstanding is 0 anyway)
        assertThat(PaymentReversalService.paymentStatus(bd("3540"), bd("0"), bd("3540"))).isEqualTo("UNPAID");
    }

    @Test
    void reasonRules() {
        assertThat(PaymentReversalService.checkReason("  entered twice  ")).isEqualTo("entered twice");
        assertThatThrownBy(() -> PaymentReversalService.checkReason("abc")).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> PaymentReversalService.checkReason(null)).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> PaymentReversalService.checkReason("x".repeat(501))).isInstanceOf(ApiException.class);
    }
}
