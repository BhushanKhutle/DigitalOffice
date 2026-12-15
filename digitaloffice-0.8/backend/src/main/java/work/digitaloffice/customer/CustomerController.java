package work.digitaloffice.customer;
import org.springframework.data.domain.Page;
import org.springframework.web.bind.annotation.RequestParam;
import work.digitaloffice.common.PageQuery;
import work.digitaloffice.common.PageResult;

import static work.digitaloffice.common.Validation.blankToNull;
import static work.digitaloffice.common.Validation.upperOrNull;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.ImportResult;
import work.digitaloffice.common.Validation;

@RestController
@RequestMapping("/api/businesses/{businessId}/customers")
public class CustomerController {

    public record CustomerRequest(
            @NotBlank @Size(max = 200) String name,
            @Pattern(regexp = Validation.GSTIN_OR_EMPTY, message = "Invalid GSTIN format") String gstin,
            @Size(max = 20) String phone,
            @Email @Size(max = 320) String email,
            @Size(max = 1000) String billingAddress,
            @Pattern(regexp = Validation.STATE_CODE_OR_EMPTY, message = "Invalid state") String stateCode) {}

    private final CustomerRepository customers;
    private final BusinessAccessService access;

    public CustomerController(CustomerRepository customers, BusinessAccessService access) {
        this.customers = customers;
        this.access = access;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<Customer> list(@PathVariable Long businessId) {
        access.require(businessId);
        return customers.findByBusinessIdOrderByNameAsc(businessId);
    }

    @PostMapping
    @Transactional
    public Customer create(@PathVariable Long businessId, @Valid @RequestBody CustomerRequest req) {
        access.require(businessId);
        Customer c = new Customer();
        c.setBusinessId(businessId);
        apply(c, req);
        return customers.save(c);
    }

    @PutMapping("/{customerId}")
    @Transactional
    public Customer update(@PathVariable Long businessId, @PathVariable Long customerId,
                           @Valid @RequestBody CustomerRequest req) {
        access.require(businessId);
        Customer c = customers.findByIdAndBusinessId(customerId, businessId)
                .orElseThrow(() -> ApiException.notFound("Customer"));
        apply(c, req);
        return c;
    }

    public record ImportCustomer(String name, String gstin, String phone, String email, String billingAddress,
                                 String stateCode) {}

    public record CustomerImportRequest(@jakarta.validation.constraints.NotNull
                                        @Size(max = 5000, message = "At most 5000 rows per import") List<ImportCustomer> rows,
                                        boolean updateExisting) {}

    private static final java.util.regex.Pattern GSTIN = java.util.regex.Pattern.compile(Validation.GSTIN_OR_EMPTY);
    private static final java.util.regex.Pattern EMAIL = java.util.regex.Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    /** Bulk import. Existing customers are matched by GSTIN, otherwise by name (case-insensitive). */
    @PostMapping("/import")
    @Transactional
    public ImportResult importCustomers(@PathVariable Long businessId, @Valid @RequestBody CustomerImportRequest req) {
        access.requireManager(businessId);
        java.util.Map<String, Customer> byGstin = new java.util.HashMap<>();
        java.util.Map<String, Customer> byName = new java.util.HashMap<>();
        for (Customer c : customers.findByBusinessIdOrderByNameAsc(businessId)) {
            if (c.getGstin() != null) byGstin.put(c.getGstin(), c);
            byName.putIfAbsent(c.getName().toLowerCase(java.util.Locale.ROOT), c);
        }
        int created = 0, updated = 0, skipped = 0;
        List<ImportResult.RowError> errors = new java.util.ArrayList<>();
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (int i = 0; i < req.rows().size(); i++) {
            ImportCustomer r = req.rows().get(i);
            String name = blankToNull(r.name());
            String gstin = upperOrNull(r.gstin());
            String state = blankToNull(r.stateCode());
            if (state != null && state.length() == 1) state = "0" + state; // Excel drops the leading zero
            String email = blankToNull(r.email());
            String err = name == null ? "Name is required"
                    : name.length() > 200 ? "Name is longer than 200 characters"
                    : gstin != null && !GSTIN.matcher(gstin).matches() ? "Invalid GSTIN format"
                    : state != null && !state.matches("^[0-9]{2}$") ? "State code must be 2 digits (e.g. 27)"
                    : gstin != null && state != null && !gstin.startsWith(state) ? "GSTIN does not match the state code"
                    : email != null && !EMAIL.matcher(email).matches() ? "Invalid email"
                    : r.phone() != null && r.phone().trim().length() > 20 ? "Phone is longer than 20 characters"
                    : null;
            if (err != null) {
                errors.add(new ImportResult.RowError(i, err));
                continue;
            }
            String key = gstin != null ? "G:" + gstin : "N:" + name.toLowerCase(java.util.Locale.ROOT);
            if (!seen.add(key)) {
                errors.add(new ImportResult.RowError(i, "Duplicate of an earlier row in this file"));
                continue;
            }
            Customer existing = gstin != null ? byGstin.get(gstin) : null;
            if (existing == null) existing = byName.get(name.toLowerCase(java.util.Locale.ROOT));
            CustomerRequest cr = new CustomerRequest(name,
                    gstin != null ? gstin : existing != null ? existing.getGstin() : null,
                    r.phone() != null ? r.phone() : existing != null ? existing.getPhone() : null,
                    email != null ? email : existing != null ? existing.getEmail() : null,
                    r.billingAddress() != null ? r.billingAddress() : existing != null ? existing.getBillingAddress() : null,
                    state != null ? state : existing != null ? existing.getStateCode() : null);
            if (existing != null) {
                if (!req.updateExisting()) {
                    skipped++;
                    continue;
                }
                apply(existing, cr);
                updated++;
            } else {
                Customer c = new Customer();
                c.setBusinessId(businessId);
                apply(c, cr);
                c = customers.save(c);
                if (c.getGstin() != null) byGstin.put(c.getGstin(), c);
                byName.putIfAbsent(c.getName().toLowerCase(java.util.Locale.ROOT), c);
                created++;
            }
        }
        return new ImportResult(created, updated, skipped, errors);
    }

    private static void apply(Customer c, CustomerRequest r) {
        String gstin = upperOrNull(r.gstin());
        String state = blankToNull(r.stateCode());
        if (gstin != null && state == null) {
            state = gstin.substring(0, 2);
        }
        c.setName(r.name().trim());
        c.setGstin(gstin);
        c.setPhone(blankToNull(r.phone()));
        c.setEmail(blankToNull(r.email()));
        c.setBillingAddress(blankToNull(r.billingAddress()));
        c.setStateCode(state);
    }

@GetMapping("/page")
    @Transactional(readOnly = true)
    public PageResult<Customer> page(
            @PathVariable Long businessId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size,
            @RequestParam(required = false) String q) {

        access.require(businessId);

        return PageResult.from(
                customers.searchPage(
                        businessId,
                        PageQuery.search(q),
                        PageQuery.of(page, size, "name:asc", "id:asc")
                )
        );
    }

}
