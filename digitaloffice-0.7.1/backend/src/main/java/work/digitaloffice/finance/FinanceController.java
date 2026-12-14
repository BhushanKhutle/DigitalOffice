package work.digitaloffice.finance;

import static work.digitaloffice.common.Validation.blankToNull;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.AuditService;
import work.digitaloffice.security.CurrentUser;

@RestController
@RequestMapping("/api/businesses/{businessId}/finance")
public class FinanceController {

    private static final String MODES = "CASH|UPI|CARD|BANK|CHEQUE|OTHER";
    private static final List<String> DEFAULT_CATEGORIES =
            List.of("Rent", "Salaries", "Utilities", "Purchases", "Transport", "Maintenance", "Marketing", "Other");

    public record SaleRequest(@NotNull LocalDate saleDate,
                              @NotNull @DecimalMin(value = "0", inclusive = false) BigDecimal amount,
                              @NotBlank @Pattern(regexp = MODES) String paymentMode,
                              @Size(max = 500) String description) {}

    public record ExpenseRequest(@NotNull LocalDate expenseDate,
                                 @NotNull @DecimalMin(value = "0", inclusive = false) BigDecimal amount,
                                 @NotBlank @Pattern(regexp = MODES) String paymentMode,
                                 @NotBlank @Size(max = 100) String category,
                                 @Size(max = 500) String description) {}

    public record CategoryRequest(@NotBlank @Size(max = 100) String name) {}

    public record DailyRow(LocalDate date, BigDecimal sales, BigDecimal expenses, BigDecimal net) {}

    public record Summary(LocalDate from, LocalDate to, BigDecimal totalSales, BigDecimal cashSales,
                          BigDecimal digitalSales, BigDecimal totalExpenses, BigDecimal profit,
                          Map<String, BigDecimal> expensesByCategory, List<DailyRow> daily) {}

    private final SaleRepository sales;
    private final ExpenseRepository expenses;
    private final ExpenseCategoryRepository categories;
    private final BusinessAccessService access;
    private final AuditService audit;

    public FinanceController(SaleRepository sales, ExpenseRepository expenses, ExpenseCategoryRepository categories,
                             BusinessAccessService access, AuditService audit) {
        this.sales = sales;
        this.expenses = expenses;
        this.categories = categories;
        this.access = access;
        this.audit = audit;
    }

    // ---------- Sales ----------

    @GetMapping("/sales")
    @Transactional(readOnly = true)
    public List<Sale> listSales(@PathVariable Long businessId,
                                @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        access.require(businessId);
        LocalDate[] r = range(from, to);
        return sales.findByBusinessIdAndSaleDateBetweenOrderBySaleDateDescIdDesc(businessId, r[0], r[1]);
    }

    @PostMapping("/sales")
    @Transactional
    public Sale addSale(@PathVariable Long businessId, @Valid @RequestBody SaleRequest req) {
        access.require(businessId);
        Sale s = new Sale();
        s.setBusinessId(businessId);
        s.setSaleDate(req.saleDate());
        s.setAmount(req.amount());
        s.setPaymentMode(req.paymentMode());
        s.setDescription(blankToNull(req.description()));
        s = sales.save(s);
        audit.log(businessId, CurrentUser.id(), "SALE", s.getId(), "CREATE", Map.of("amount", s.getAmount()));
        return s;
    }

    @DeleteMapping("/sales/{saleId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void deleteSale(@PathVariable Long businessId, @PathVariable Long saleId) {
        access.requireManager(businessId);
        Sale s = sales.findByIdAndBusinessId(saleId, businessId).orElseThrow(() -> ApiException.notFound("Sale"));
        audit.log(businessId, CurrentUser.id(), "SALE", s.getId(), "DELETE",
                Map.of("amount", s.getAmount(), "date", s.getSaleDate().toString()));
        sales.delete(s);
    }

    // ---------- Expenses ----------

    @GetMapping("/expenses")
    @Transactional(readOnly = true)
    public List<Expense> listExpenses(@PathVariable Long businessId,
                                      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        access.require(businessId);
        LocalDate[] r = range(from, to);
        return expenses.findByBusinessIdAndExpenseDateBetweenOrderByExpenseDateDescIdDesc(businessId, r[0], r[1]);
    }

    @PostMapping("/expenses")
    @Transactional
    public Expense addExpense(@PathVariable Long businessId, @Valid @RequestBody ExpenseRequest req) {
        access.require(businessId);
        Expense e = new Expense();
        e.setBusinessId(businessId);
        e.setExpenseDate(req.expenseDate());
        e.setAmount(req.amount());
        e.setPaymentMode(req.paymentMode());
        e.setCategory(req.category().trim());
        e.setDescription(blankToNull(req.description()));
        e = expenses.save(e);
        audit.log(businessId, CurrentUser.id(), "EXPENSE", e.getId(), "CREATE", Map.of("amount", e.getAmount()));
        return e;
    }

    @DeleteMapping("/expenses/{expenseId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void deleteExpense(@PathVariable Long businessId, @PathVariable Long expenseId) {
        access.requireManager(businessId);
        Expense e = expenses.findByIdAndBusinessId(expenseId, businessId)
                .orElseThrow(() -> ApiException.notFound("Expense"));
        audit.log(businessId, CurrentUser.id(), "EXPENSE", e.getId(), "DELETE",
                Map.of("amount", e.getAmount(), "date", e.getExpenseDate().toString()));
        expenses.delete(e);
    }

    // ---------- Categories ----------

    @GetMapping("/expense-categories")
    @Transactional
    public List<String> listCategories(@PathVariable Long businessId) {
        access.require(businessId);
        List<ExpenseCategory> list = categories.findByBusinessIdOrderByNameAsc(businessId);
        if (list.isEmpty()) {
            for (String name : DEFAULT_CATEGORIES) {
                ExpenseCategory c = new ExpenseCategory();
                c.setBusinessId(businessId);
                c.setName(name);
                categories.save(c);
            }
            return DEFAULT_CATEGORIES.stream().sorted().toList();
        }
        return list.stream().map(ExpenseCategory::getName).toList();
    }

    @PostMapping("/expense-categories")
    @Transactional
    public List<String> addCategory(@PathVariable Long businessId, @Valid @RequestBody CategoryRequest req) {
        access.require(businessId);
        String name = req.name().trim();
        if (!categories.existsByBusinessIdAndNameIgnoreCase(businessId, name)) {
            ExpenseCategory c = new ExpenseCategory();
            c.setBusinessId(businessId);
            c.setName(name);
            categories.save(c);
        }
        return categories.findByBusinessIdOrderByNameAsc(businessId).stream().map(ExpenseCategory::getName).toList();
    }

    // ---------- Summary ----------

    @GetMapping("/summary")
    @Transactional(readOnly = true)
    public Summary summary(@PathVariable Long businessId,
                           @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                           @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        access.requireFinancials(businessId); // contains profit
        LocalDate[] r = range(from, to);
        List<Sale> s = sales.findByBusinessIdAndSaleDateBetweenOrderBySaleDateDescIdDesc(businessId, r[0], r[1]);
        List<Expense> e = expenses.findByBusinessIdAndExpenseDateBetweenOrderByExpenseDateDescIdDesc(businessId, r[0], r[1]);

        BigDecimal total = BigDecimal.ZERO, cash = BigDecimal.ZERO, exp = BigDecimal.ZERO;
        Map<LocalDate, BigDecimal[]> daily = new TreeMap<>();
        Map<String, BigDecimal> byCategory = new TreeMap<>();

        for (Sale x : s) {
            total = total.add(x.getAmount());
            if ("CASH".equals(x.getPaymentMode())) cash = cash.add(x.getAmount());
            BigDecimal[] row = daily.computeIfAbsent(x.getSaleDate(), d -> new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
            row[0] = row[0].add(x.getAmount());
        }
        for (Expense x : e) {
            exp = exp.add(x.getAmount());
            byCategory.merge(x.getCategory(), x.getAmount(), BigDecimal::add);
            BigDecimal[] row = daily.computeIfAbsent(x.getExpenseDate(), d -> new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
            row[1] = row[1].add(x.getAmount());
        }
        List<DailyRow> rows = daily.entrySet().stream()
                .map(en -> new DailyRow(en.getKey(), en.getValue()[0], en.getValue()[1],
                        en.getValue()[0].subtract(en.getValue()[1])))
                .toList();
        return new Summary(r[0], r[1], total, cash, total.subtract(cash), exp, total.subtract(exp), byCategory, rows);
    }

    private static LocalDate[] range(LocalDate from, LocalDate to) {
        LocalDate t = to != null ? to : work.digitaloffice.common.BusinessDates.today();
        LocalDate f = from != null ? from : t.withDayOfMonth(1);
        if (f.isAfter(t)) {
            throw ApiException.badRequest("'from' must be on or before 'to'");
        }
        if (f.plusYears(1).isBefore(t)) {
            throw ApiException.badRequest("Date range cannot exceed one year");
        }
        return new LocalDate[]{f, t};
    }
}
