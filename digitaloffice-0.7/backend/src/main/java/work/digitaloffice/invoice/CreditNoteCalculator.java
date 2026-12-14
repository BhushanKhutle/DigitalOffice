package work.digitaloffice.invoice;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Pure arithmetic for crediting part of an invoice line. The credited share is proportional to quantity,
 * so a partial credit always uses the same effective rate, discount and tax as the original line.
 * The LAST credit for a line takes the exact remainder of every amount, so the sum of all credit notes
 * equals the original line to the paisa (no rounding drift).
 */
public final class CreditNoteCalculator {

    private CreditNoteCalculator() {}

    public record LineAmounts(BigDecimal quantity, BigDecimal discount, BigDecimal taxable,
                              BigDecimal cgst, BigDecimal sgst, BigDecimal igst, BigDecimal total) {

        public LineAmounts minus(LineAmounts o) {
            return new LineAmounts(quantity.subtract(o.quantity), discount.subtract(o.discount),
                    taxable.subtract(o.taxable), cgst.subtract(o.cgst), sgst.subtract(o.sgst),
                    igst.subtract(o.igst), total.subtract(o.total));
        }

        public static LineAmounts zero() {
            BigDecimal z = BigDecimal.ZERO.setScale(2);
            return new LineAmounts(BigDecimal.ZERO, z, z, z, z, z, z);
        }
    }

    /**
     * @param original  the invoice line
     * @param remaining what has not been credited yet (original minus earlier credit notes)
     * @param qty       quantity to credit now (0 < qty <= remaining.quantity)
     */
    public static LineAmounts credit(LineAmounts original, LineAmounts remaining, BigDecimal qty) {
        if (qty == null || qty.signum() <= 0) {
            throw new IllegalArgumentException("Credit quantity must be greater than zero");
        }
        if (qty.compareTo(remaining.quantity()) > 0) {
            throw new IllegalArgumentException("Credit quantity " + qty.stripTrailingZeros().toPlainString()
                    + " is more than the remaining " + remaining.quantity().stripTrailingZeros().toPlainString());
        }
        if (qty.compareTo(remaining.quantity()) == 0) {
            return remaining; // last credit: exact remainder
        }
        BigDecimal ratio = qty.divide(original.quantity(), 12, RoundingMode.HALF_UP);
        BigDecimal taxable = share(original.taxable(), ratio);
        BigDecimal cgst = share(original.cgst(), ratio);
        BigDecimal sgst = share(original.sgst(), ratio);
        BigDecimal igst = share(original.igst(), ratio);
        BigDecimal discount = share(original.discount(), ratio);
        return new LineAmounts(qty, discount, taxable, cgst, sgst, igst, taxable.add(cgst).add(sgst).add(igst));
    }

    private static BigDecimal share(BigDecimal amount, BigDecimal ratio) {
        return amount.multiply(ratio).setScale(2, RoundingMode.HALF_UP);
    }
}
