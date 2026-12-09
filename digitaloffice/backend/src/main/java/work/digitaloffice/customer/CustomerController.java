package work.digitaloffice.customer;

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
}
