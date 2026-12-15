package work.digitaloffice.business;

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
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.Validation;
import work.digitaloffice.security.CurrentUser;

@RestController
@RequestMapping("/api/businesses")
public class BusinessController {

    public record BusinessRequest(
            @NotBlank @Size(max = 200) String name,
            @Size(max = 200) String legalName,
            @Pattern(regexp = Validation.GSTIN_OR_EMPTY, message = "Invalid GSTIN format") String gstin,
            @NotBlank @Pattern(regexp = Validation.STATE_CODE, message = "Select a state") String stateCode,
            @Size(max = 300) String addressLine1,
            @Size(max = 300) String addressLine2,
            @Size(max = 100) String city,
            @Pattern(regexp = "^$|^[0-9]{6}$", message = "PIN code must be 6 digits") String pincode,
            @Size(max = 20) String phone,
            @Email @Size(max = 320) String email,
            @Pattern(regexp = "^$|^[A-Za-z0-9]{1,5}$", message = "Prefix: up to 5 letters/digits") String invoicePrefix,
            @Size(max = 2000) String bankDetails) {}

    private final BusinessRepository businesses;
    private final BusinessUserRepository members;
    private final BusinessAccessService access;
    private final com.fasterxml.jackson.databind.ObjectMapper mapper;

    public BusinessController(BusinessRepository businesses, BusinessUserRepository members,
                              BusinessAccessService access, com.fasterxml.jackson.databind.ObjectMapper mapper) {
        this.businesses = businesses;
        this.members = members;
        this.access = access;
        this.mapper = mapper;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<Business> mine() {
        List<Long> ids = members.findByUserId(CurrentUser.id()).stream().map(BusinessUser::getBusinessId).toList();
        return businesses.findAllById(ids);
    }

    @PostMapping
    @Transactional
    public Business create(@Valid @RequestBody BusinessRequest req) {
        Business b = new Business();
        apply(b, req);
        b = businesses.save(b);

        BusinessUser m = new BusinessUser();
        m.setBusinessId(b.getId());
        m.setUserId(CurrentUser.id());
        m.setRole(BusinessUser.OWNER);
        members.save(m);
        return b;
    }

    @GetMapping("/{businessId}")
    @Transactional(readOnly = true)
    public Business get(@PathVariable Long businessId) {
        access.require(businessId);
        return businesses.findById(businessId).orElseThrow(() -> ApiException.notFound("Business"));
    }

    @PutMapping("/{businessId}")
    @Transactional
    public Business update(@PathVariable Long businessId, @Valid @RequestBody BusinessRequest req) {
        access.requireRole(businessId, BusinessUser.OWNER, BusinessUser.ADMIN);
        Business b = businesses.findById(businessId).orElseThrow(() -> ApiException.notFound("Business"));
        apply(b, req);
        return b;
    }

    public record DocumentSettingsRequest(@Size(max = 420_000) String logoDataUrl, @Size(max = 10_000) String settings) {}

    private static final java.util.regex.Pattern LOGO_PREFIX =
            java.util.regex.Pattern.compile("^data:image/(png|jpeg|webp);base64,");
    private static final int MAX_LOGO_BYTES = 300 * 1024;

    /** Saves logo + layout options. SVG is not accepted (it can carry scripts). */
    @PutMapping("/{businessId}/document-settings")
    @Transactional
    public Business documentSettings(@PathVariable Long businessId, @Valid @RequestBody DocumentSettingsRequest req) {
        access.requireRole(businessId, BusinessUser.OWNER, BusinessUser.ADMIN);
        Business b = businesses.findById(businessId).orElseThrow(() -> ApiException.notFound("Business"));

        String logo = blankToNull(req.logoDataUrl());
        if (logo != null) {
            java.util.regex.Matcher m = LOGO_PREFIX.matcher(logo);
            if (!m.find()) throw ApiException.badRequest("Logo must be a PNG, JPG or WebP image");
            byte[] bytes;
            try {
                bytes = java.util.Base64.getDecoder().decode(logo.substring(m.end()));
            } catch (IllegalArgumentException e) {
                throw ApiException.badRequest("Logo image data is invalid");
            }
            if (bytes.length > MAX_LOGO_BYTES) throw ApiException.badRequest("Logo must be smaller than 300 KB");
        }

        String settings = blankToNull(req.settings());
        if (settings != null) {
            try {
                com.fasterxml.jackson.databind.JsonNode node = mapper.readTree(settings);
                if (node == null || !node.isObject()) throw ApiException.badRequest("Layout settings must be a JSON object");
                settings = mapper.writeValueAsString(node); // normalised
            } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
                throw ApiException.badRequest("Layout settings are not valid JSON");
            }
        }
        b.setLogoDataUrl(logo);
        b.setDocumentSettings(settings);
        return b;
    }

    private static void apply(Business b, BusinessRequest r) {
        String gstin = upperOrNull(r.gstin());
        if (gstin != null && !gstin.startsWith(r.stateCode())) {
            throw ApiException.badRequest("GSTIN state code (first 2 digits) does not match the selected state");
        }
        b.setName(r.name().trim());
        b.setLegalName(blankToNull(r.legalName()));
        b.setGstin(gstin);
        b.setStateCode(r.stateCode());
        b.setAddressLine1(blankToNull(r.addressLine1()));
        b.setAddressLine2(blankToNull(r.addressLine2()));
        b.setCity(blankToNull(r.city()));
        b.setPincode(blankToNull(r.pincode()));
        b.setPhone(blankToNull(r.phone()));
        b.setEmail(blankToNull(r.email()));
        String prefix = upperOrNull(r.invoicePrefix());
        b.setInvoicePrefix(prefix == null ? "INV" : prefix);
        b.setBankDetails(blankToNull(r.bankDetails()));
    }
}
