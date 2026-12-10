package work.digitaloffice.invoice;

import static work.digitaloffice.common.Validation.blankToNull;
import static work.digitaloffice.common.Validation.upperOrNull;

import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;
import work.digitaloffice.business.Business;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.customer.Customer;
import work.digitaloffice.customer.CustomerRepository;
import work.digitaloffice.inventory.ProductRepository;
import work.digitaloffice.invoice.InvoiceDtos.ItemRequest;

/**
 * Shared logic for GST documents (invoices, quotations, purchases): party resolution, place of supply,
 * product ownership checks and line calculation. Keeps the tax rules in one place.
 */
@Component
public class TaxDocumentSupport {

    public record Party(Customer customer, String name, String gstin, String address, String placeOfSupply,
                        boolean intraState) {}

    public record CalculatedLine(ItemRequest request, GstCalculator.LineResult result) {}

    private final CustomerRepository customers;
    private final ProductRepository products;

    public TaxDocumentSupport(CustomerRepository customers, ProductRepository products) {
        this.customers = customers;
        this.products = products;
    }

    public void requireStateConfigured(Business business) {
        if (business.getStateCode() == null) {
            throw ApiException.badRequest("Set your business state in Business Profile first");
        }
    }

    /** Resolves customer (master or one-time) and decides intra/inter-state supply. */
    public Party resolveCustomer(Business business, Long customerId, String name, String gstin, String address,
                                 String placeOfSupply) {
        Customer c = null;
        if (customerId != null) {
            c = customers.findByIdAndBusinessId(customerId, business.getId())
                    .orElseThrow(() -> ApiException.notFound("Customer"));
        }
        String partyName = c != null ? c.getName() : blankToNull(name);
        if (partyName == null) {
            throw ApiException.badRequest("Customer name is required");
        }
        String pos = blankToNull(placeOfSupply);
        if (pos == null && c != null) pos = c.getStateCode();
        if (pos == null) pos = business.getStateCode();
        return new Party(c, partyName,
                c != null ? c.getGstin() : upperOrNull(gstin),
                c != null ? c.getBillingAddress() : blankToNull(address),
                pos, pos.equals(business.getStateCode()));
    }

    /** Validates product ownership and computes every line. */
    public List<CalculatedLine> calculate(Long businessId, List<ItemRequest> items, boolean intraState) {
        List<CalculatedLine> out = new ArrayList<>();
        for (ItemRequest it : items) {
            if (it.productId() != null) {
                products.findByIdAndBusinessId(it.productId(), businessId)
                        .orElseThrow(() -> ApiException.notFound("Product"));
            }
            out.add(new CalculatedLine(it, GstCalculator.line(
                    new GstCalculator.LineInput(it.quantity(), it.unitPrice(), it.effectiveDiscount(), it.taxRate()),
                    intraState)));
        }
        return out;
    }

    public static GstCalculator.Totals totals(List<CalculatedLine> lines) {
        return GstCalculator.totals(lines.stream().map(CalculatedLine::result).toList());
    }
}
