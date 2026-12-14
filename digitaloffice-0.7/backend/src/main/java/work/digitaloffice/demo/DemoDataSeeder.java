package work.digitaloffice.demo;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import work.digitaloffice.business.Business;
import work.digitaloffice.business.BusinessRepository;
import work.digitaloffice.business.BusinessUser;
import work.digitaloffice.business.BusinessUserRepository;
import work.digitaloffice.customer.Customer;
import work.digitaloffice.customer.CustomerRepository;
import work.digitaloffice.finance.Expense;
import work.digitaloffice.finance.ExpenseRepository;
import work.digitaloffice.finance.Sale;
import work.digitaloffice.finance.SaleRepository;
import work.digitaloffice.inventory.Product;
import work.digitaloffice.inventory.ProductRepository;
import work.digitaloffice.inventory.StockService;
import work.digitaloffice.invoice.Invoice;
import work.digitaloffice.invoice.InvoiceDtos.InvoiceRequest;
import work.digitaloffice.invoice.InvoiceDtos.ItemRequest;
import work.digitaloffice.invoice.InvoiceDtos.PaymentRequest;
import work.digitaloffice.invoice.InvoiceService;
import work.digitaloffice.user.AuthIdentityRepository;
import work.digitaloffice.user.User;
import work.digitaloffice.user.UserService;

/**
 * Creates a demo user with a sample business and data, for testing before Google Sign-In is set up.
 * Runs only when DEV_LOGIN_ENABLED=true, and only once (skipped if the demo user already exists).
 *
 * Login: "Continue as Demo User" on /login (email demo@digitaloffice.work).
 */
@Component
@ConditionalOnProperty(name = "app.env", havingValue = "dev")
public class DemoDataSeeder implements ApplicationRunner {

    public static final String DEMO_EMAIL = "demo@digitaloffice.work";
    private static final Logger log = LoggerFactory.getLogger(DemoDataSeeder.class);

    private final AuthIdentityRepository identities;
    private final UserService users;
    private final BusinessRepository businesses;
    private final BusinessUserRepository members;
    private final CustomerRepository customers;
    private final ProductRepository products;
    private final StockService stock;
    private final InvoiceService invoices;
    private final SaleRepository sales;
    private final ExpenseRepository expenses;
    private final TransactionTemplate tx;
    private final work.digitaloffice.config.AppProperties props;
    private final org.springframework.security.crypto.password.PasswordEncoder passwordEncoder;

    public DemoDataSeeder(AuthIdentityRepository identities, UserService users, BusinessRepository businesses,
                          BusinessUserRepository members, CustomerRepository customers, ProductRepository products,
                          StockService stock, InvoiceService invoices, SaleRepository sales,
                          ExpenseRepository expenses, TransactionTemplate tx,
                          work.digitaloffice.config.AppProperties props,
                          org.springframework.security.crypto.password.PasswordEncoder passwordEncoder) {
        this.props = props;
        this.passwordEncoder = passwordEncoder;
        this.identities = identities;
        this.users = users;
        this.businesses = businesses;
        this.members = members;
        this.customers = customers;
        this.products = products;
        this.stock = stock;
        this.invoices = invoices;
        this.sales = sales;
        this.expenses = expenses;
        this.tx = tx;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!props.devLoginActive()) {
            return; // demo data only makes sense when the demo login can be used
        }
        if (identities.findByProviderAndProviderSubject("DEV", DEMO_EMAIL).isPresent()) {
            ensureDemoPassword();
            return;
        }
        try {
            tx.executeWithoutResult(status -> seed());
            ensureDemoPassword();
            log.info("Demo data created. Sign in with 'Continue as Demo User' ({})", DEMO_EMAIL);
        } catch (RuntimeException e) {
            log.warn("Could not create demo data: {}", e.getMessage(), e);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    /** DEV ONLY: demo user can also sign in with user ID + password (idempotent; skipped if a password exists). */
    public static final String DEMO_PASSWORD = "DigitalOffice#2026";

    private void ensureDemoPassword() {
        try {
            tx.executeWithoutResult(status -> {
                var dev = identities.findByProviderAndProviderSubject("DEV", DEMO_EMAIL).orElse(null);
                if (dev == null || identities.findByProviderAndProviderSubject("PASSWORD", DEMO_EMAIL).isPresent()) return;
                var pw = new work.digitaloffice.user.AuthIdentity();
                pw.setUserId(dev.getUserId());
                pw.setProvider("PASSWORD");
                pw.setProviderSubject(DEMO_EMAIL);
                pw.setEmail(DEMO_EMAIL);
                pw.setPasswordHash(passwordEncoder.encode(DEMO_PASSWORD));
                pw.setPasswordChangedAt(java.time.OffsetDateTime.now());
                identities.save(pw);
                users.markEmailVerified(dev.getUserId());
                log.info("Demo user can also sign in with {} / {} (dev only)", DEMO_EMAIL, DEMO_PASSWORD);
            });
        } catch (RuntimeException e) {
            log.warn("Could not set the demo password: {}", e.getMessage());
        }
    }

    private void seed() {
        User user = users.loginWithIdentity("DEV", DEMO_EMAIL, DEMO_EMAIL, "Demo User", null);
        // Services check the current user, so act as the demo user while seeding.
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(user.getId(), null, List.of()));

        // ---- Business ----
        Business b = new Business();
        b.setName("Demo Traders");
        b.setLegalName("Demo Traders Private Limited");
        b.setGstin("27AAPFD1234A1Z5");
        b.setStateCode("27");
        b.setAddressLine1("Shop 12, Market Road");
        b.setAddressLine2("Andheri East");
        b.setCity("Mumbai");
        b.setPincode("400069");
        b.setPhone("+91 98200 00000");
        b.setEmail(DEMO_EMAIL);
        b.setInvoicePrefix("INV");
        b.setBankDetails("Demo Bank, A/c 001234567890, IFSC DEMO0001234\nUPI: demotraders@upi");
        b = businesses.save(b);
        Long bid = b.getId();

        BusinessUser m = new BusinessUser();
        m.setBusinessId(bid);
        m.setUserId(user.getId());
        m.setRole(BusinessUser.OWNER);
        members.save(m);

        // ---- Customers ----
        Customer sharma = customer(bid, "Sharma Electronics", "27ABCDE1234F1Z5", "27",
                "21 Linking Road, Bandra West, Mumbai 400050", "+91 98111 11111");
        Customer patel = customer(bid, "Patel Hardware", "24AAACP5678K1Z2", "24",
                "5 CG Road, Navrangpura, Ahmedabad 380009", "+91 98222 22222");
        customer(bid, "Rao General Stores", null, "29", "MG Road, Bengaluru 560001", "+91 98333 33333");

        // ---- Products (with opening stock) ----
        Product bulb = product(bid, "LED Bulb 9W", "LED-9W", "8539", "NOS", "120", "85", "12", "50", false, "200");
        Product board = product(bid, "Extension Board 4-way", "EXT-4W", "8536", "NOS", "450", "310", "18", "10", false, "40");
        Product fan = product(bid, "Ceiling Fan 1200mm", "FAN-1200", "8414", "NOS", "1850", "1400", "18", "10", false, "8");
        product(bid, "Copper Wire 1.5mm (90m)", "WIRE-15", "8544", "ROLL", "1650", "1300", "18", "5", false, "25");
        Product install = product(bid, "Installation Service", null, "9987", "JOB", "500", "0", "18", "0", true, null);

        LocalDate today = LocalDate.now();

        // ---- Invoices ----
        // Intra-state (Maharashtra -> Maharashtra): CGST + SGST, fully paid
        Invoice inv1 = invoices.create(bid, new InvoiceRequest(sharma.getId(), null, null, null, null, today, today.plusDays(15),
                "Thank you for your business.", List.of(
                        item(bulb, "20", "0"),
                        item(fan, "2", "5"))));
        invoices.recordPayment(bid, inv1.getId(),
                new PaymentRequest(inv1.getGrandTotal(), today, "UPI", "UPI-DEMO-0001"));

        // Inter-state (Maharashtra -> Gujarat): IGST, unpaid
        invoices.create(bid, new InvoiceRequest(patel.getId(), null, null, null, null, today, today.plusDays(30),
                "Goods once sold will not be taken back.", List.of(
                        item(board, "5", "0"),
                        item(install, "1", "0"))));

        // ---- Sales & expenses ----
        sale(bid, today, "3500", "CASH", "Counter sales");
        sale(bid, today, "5200", "UPI", "Counter sales");
        sale(bid, today.minusDays(1), "4100", "CASH", "Counter sales");
        sale(bid, today.minusDays(1), "2750", "CARD", "Counter sales");
        expense(bid, today, "15000", "BANK", "Rent", "Shop rent");
        expense(bid, today.minusDays(1), "2300", "UPI", "Utilities", "Electricity bill");
        expense(bid, today.minusDays(1), "800", "CASH", "Transport", "Delivery to Andheri");
    }

    private Customer customer(Long bid, String name, String gstin, String state, String address, String phone) {
        Customer c = new Customer();
        c.setBusinessId(bid);
        c.setName(name);
        c.setGstin(gstin);
        c.setStateCode(state);
        c.setBillingAddress(address);
        c.setPhone(phone);
        return customers.save(c);
    }

    private Product product(Long bid, String name, String sku, String hsn, String unit, String price, String cost,
                            String rate, String lowStock, boolean service, String opening) {
        Product p = new Product();
        p.setBusinessId(bid);
        p.setName(name);
        p.setSku(sku);
        p.setHsnSac(hsn);
        p.setUnit(unit);
        p.setSalePrice(new BigDecimal(price));
        p.setPurchasePrice(new BigDecimal(cost));
        p.setTaxRate(new BigDecimal(rate));
        p.setLowStockThreshold(new BigDecimal(lowStock));
        p.setService(service);
        p = products.save(p);
        if (opening != null) {
            stock.record(bid, p.getId(), StockService.OPENING, new BigDecimal(opening), LocalDate.now(),
                    "Opening stock", "MANUAL", null, null);
        }
        return p;
    }

    /** discountPct is a percentage, e.g. "5" = 5%. */
    private static ItemRequest item(Product p, String qty, String discountPct) {
        return new ItemRequest(p.getId(), p.getName(), p.getHsnSac(), new BigDecimal(qty), p.getUnit(),
                p.getSalePrice(), BigDecimal.ZERO, p.getTaxRate(), new BigDecimal(discountPct));
    }

    private void sale(Long bid, LocalDate date, String amount, String mode, String note) {
        Sale s = new Sale();
        s.setBusinessId(bid);
        s.setSaleDate(date);
        s.setAmount(new BigDecimal(amount));
        s.setPaymentMode(mode);
        s.setDescription(note);
        sales.save(s);
    }

    private void expense(Long bid, LocalDate date, String amount, String mode, String category, String note) {
        Expense e = new Expense();
        e.setBusinessId(bid);
        e.setExpenseDate(date);
        e.setAmount(new BigDecimal(amount));
        e.setPaymentMode(mode);
        e.setCategory(category);
        e.setDescription(note);
        expenses.save(e);
    }
}
