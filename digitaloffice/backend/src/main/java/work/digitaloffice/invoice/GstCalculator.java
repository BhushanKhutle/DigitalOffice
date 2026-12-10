package work.digitaloffice.invoice;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

/**
 * Pure GST arithmetic. Intra-state supply -> CGST + SGST (half rate each); inter-state -> IGST (full rate).
 * Amounts are rounded to 2 decimals per line (HALF_UP); the grand total is rounded to the nearest rupee.
 *
 * NOTE: Validate these rules (rounding, cess, reverse charge, composition scheme, exports/SEZ) with a CA
 * before go-live. This class intentionally keeps the MVP rules simple and testable.
 */
public final class GstCalculator {

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final BigDecimal TWO = BigDecimal.valueOf(2);

    private GstCalculator() {}

    public record LineInput(BigDecimal quantity, BigDecimal unitPrice, BigDecimal discount, BigDecimal taxRate) {}

    public record LineResult(BigDecimal gross, BigDecimal discount, BigDecimal taxable,
                             BigDecimal cgst, BigDecimal sgst, BigDecimal igst, BigDecimal total) {}

    public record Totals(BigDecimal subtotal, BigDecimal discount, BigDecimal taxable,
                         BigDecimal cgst, BigDecimal sgst, BigDecimal igst,
                         BigDecimal roundOff, BigDecimal grandTotal) {}

    /** Rupee discount for a percentage: round2(round2(qty x price) x pct / 100). Mirrors lib/gst.ts. */
    public static BigDecimal percentDiscount(BigDecimal quantity, BigDecimal unitPrice, BigDecimal percent) {
        if (quantity == null || unitPrice == null || percent == null) return BigDecimal.ZERO.setScale(2);
        BigDecimal gross = money(quantity.multiply(unitPrice));
        return money(gross.multiply(percent).divide(HUNDRED));
    }

    public static LineResult line(LineInput in, boolean intraState) {
        if (in.quantity() == null || in.quantity().signum() <= 0) {
            throw new IllegalArgumentException("Quantity must be greater than zero");
        }
        if (in.unitPrice() == null || in.unitPrice().signum() < 0) {
            throw new IllegalArgumentException("Unit price must not be negative");
        }
        BigDecimal gross = money(in.quantity().multiply(in.unitPrice()));
        BigDecimal discount = money(nz(in.discount()));
        if (discount.signum() < 0 || discount.compareTo(gross) > 0) {
            throw new IllegalArgumentException("Discount must be between 0 and the line amount");
        }
        BigDecimal taxable = gross.subtract(discount);
        BigDecimal rate = nz(in.taxRate());

        BigDecimal cgst = BigDecimal.ZERO.setScale(2);
        BigDecimal sgst = BigDecimal.ZERO.setScale(2);
        BigDecimal igst = BigDecimal.ZERO.setScale(2);
        if (intraState) {
            BigDecimal half = rate.divide(TWO);
            cgst = money(taxable.multiply(half).divide(HUNDRED));
            sgst = cgst;
        } else {
            igst = money(taxable.multiply(rate).divide(HUNDRED));
        }
        BigDecimal total = taxable.add(cgst).add(sgst).add(igst);
        return new LineResult(gross, discount, taxable, cgst, sgst, igst, total);
    }

    public static Totals totals(List<LineResult> lines) {
        BigDecimal subtotal = sum(lines, LineResult::gross);
        BigDecimal discount = sum(lines, LineResult::discount);
        BigDecimal taxable = sum(lines, LineResult::taxable);
        BigDecimal cgst = sum(lines, LineResult::cgst);
        BigDecimal sgst = sum(lines, LineResult::sgst);
        BigDecimal igst = sum(lines, LineResult::igst);
        BigDecimal exact = taxable.add(cgst).add(sgst).add(igst);
        BigDecimal grand = exact.setScale(0, RoundingMode.HALF_UP).setScale(2);
        return new Totals(subtotal, discount, taxable, cgst, sgst, igst, grand.subtract(exact), grand);
    }

    private static BigDecimal sum(List<LineResult> lines, java.util.function.Function<LineResult, BigDecimal> f) {
        return lines.stream().map(f).reduce(BigDecimal.ZERO.setScale(2), BigDecimal::add);
    }

    private static BigDecimal money(BigDecimal v) {
        return v.setScale(2, RoundingMode.HALF_UP);
    }

    private static BigDecimal nz(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v;
    }
}
