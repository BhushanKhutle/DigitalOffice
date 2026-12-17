package work.digitaloffice.pos;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.invoice.InvoiceDtos.InvoiceRequest;
import work.digitaloffice.invoice.InvoiceDtos.ItemRequest;
import work.digitaloffice.invoice.InvoiceService;

class PosCheckoutFingerprintTest {
    private PosCheckoutController controller;
    private Method fingerprintMethod;

    @BeforeEach
    void setUp() throws Exception {
        controller = new PosCheckoutController(
                org.mockito.Mockito.mock(JdbcTemplate.class),
                org.mockito.Mockito.mock(InvoiceService.class),
                org.mockito.Mockito.mock(BusinessAccessService.class),
                new ObjectMapper().findAndRegisterModules());

        fingerprintMethod = PosCheckoutController.class
                .getDeclaredMethod("checkoutRequestHash", PosCheckoutController.CheckoutRequest.class);
        fingerprintMethod.setAccessible(true);
    }

    @Test
    void fingerprintIsStableAcrossRetriesWithDifferentRequestKeys() throws Exception {
        String first = fingerprint(request("request-key-0001", new BigDecimal("100.00"), "CASH"));
        String retry = fingerprint(request("request-key-0002", new BigDecimal("100.00"), "CASH"));

        assertEquals(first, retry, "The request key is excluded from the checkout operation fingerprint");
        assertEquals(64, first.length(), "SHA-256 must be represented as 64 hexadecimal characters");
    }

    @Test
    void fingerprintChangesWhenTenderAmountChanges() throws Exception {
        String original = fingerprint(request("request-key-0001", new BigDecimal("100.00"), "CASH"));
        String changed = fingerprint(request("request-key-0001", new BigDecimal("99.00"), "CASH"));

        assertNotEquals(original, changed, "A changed tender amount must not match the original fingerprint");
    }

    @Test
    void fingerprintChangesWhenTenderModeChanges() throws Exception {
        String cash = fingerprint(request("request-key-0001", new BigDecimal("100.00"), "CASH"));
        String upi = fingerprint(request("request-key-0001", new BigDecimal("100.00"), "UPI"));

        assertNotEquals(cash, upi, "A changed tender mode must not match the original fingerprint");
    }

    private String fingerprint(PosCheckoutController.CheckoutRequest request) throws Exception {
        return (String) fingerprintMethod.invoke(controller, request);
    }

    private PosCheckoutController.CheckoutRequest request(String requestKey, BigDecimal amount, String mode) {
        ItemRequest item = new ItemRequest(
                null,
                "Fingerprint test item",
                null,
                BigDecimal.ONE,
                "pcs",
                new BigDecimal("100.00"),
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                null);

        InvoiceRequest invoice = new InvoiceRequest(
                null,
                "Fingerprint Test Customer",
                null,
                null,
                null,
                LocalDate.of(2026, 12, 17),
                null,
                null,
                List.of(item));

        PosCheckoutController.Tender tender = new PosCheckoutController.Tender(amount, mode, null);
        return new PosCheckoutController.CheckoutRequest(requestKey, 1L, invoice, List.of(tender));
    }
}
