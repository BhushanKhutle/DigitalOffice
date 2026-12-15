package work.digitaloffice.hr;

import static work.digitaloffice.common.Validation.blankToNull;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Date;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.AuditService;
import work.digitaloffice.common.BusinessDates;
import work.digitaloffice.hr.HrDtos.AttendanceDay;
import work.digitaloffice.hr.HrDtos.AttendanceEntry;
import work.digitaloffice.hr.HrDtos.MonthlyRow;
import work.digitaloffice.hr.HrDtos.MonthlySummary;
import work.digitaloffice.hr.HrDtos.SalaryView;
import work.digitaloffice.invoice.InvoiceDtos.PaymentRequest;
import work.digitaloffice.security.CurrentUser;

/**
 * Attendance and salary register.
 *
 * Salary rule (simple, transparent, editable per record):
 *   absent days = ABSENT + 0.5 x HALF_DAY + days before joining date
 *   LEAVE counts as paid; unmarked days count as present
 *   gross = monthly salary x (days in month - absent days) / days in month
 *   net   = gross - advances - deductions
 * PF / ESI / PT / TDS are NOT calculated - review statutory payroll rules before release (spec 4.7).
 */
@Service
public class HrService {

    private final EmployeeRepository employees;
    private final SalaryRecordRepository salaries;
    private final BusinessAccessService access;
    private final AuditService audit;
    private final JdbcTemplate jdbc;

    public HrService(EmployeeRepository employees, SalaryRecordRepository salaries, BusinessAccessService access,
                     AuditService audit, JdbcTemplate jdbc) {
        this.employees = employees;
        this.salaries = salaries;
        this.access = access;
        this.audit = audit;
        this.jdbc = jdbc;
    }

    // ---------------- Attendance ----------------

    @Transactional(readOnly = true)
    public List<AttendanceDay> attendanceForDate(Long businessId, LocalDate date) {
        access.require(businessId);
        return jdbc.query("SELECT employee_id, status, note FROM do_attendance WHERE business_id = ? AND attendance_date = ?",
                (rs, i) -> new AttendanceDay(rs.getLong(1), rs.getString(2), rs.getString(3)),
                businessId, Date.valueOf(date));
    }

    @Transactional
    public int saveAttendance(Long businessId, LocalDate date, List<AttendanceEntry> entries) {
        access.require(businessId);
        if (date.isAfter(BusinessDates.today())) {
            throw ApiException.badRequest("Attendance cannot be marked for a future date");
        }
        Set<Long> valid = employees.findByBusinessIdOrderByNameAsc(businessId).stream()
                .map(Employee::getId).collect(Collectors.toSet());
        int n = 0;
        for (AttendanceEntry e : entries) {
            if (!valid.contains(e.employeeId())) {
                throw ApiException.notFound("Employee " + e.employeeId());
            }
            n += jdbc.update("""
                    INSERT INTO do_attendance (business_id, employee_id, attendance_date, status, note)
                    VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT (employee_id, attendance_date)
                    DO UPDATE SET status = EXCLUDED.status, note = EXCLUDED.note, updated_at = now()
                    """, businessId, e.employeeId(), Date.valueOf(date), e.status(), blankToNull(e.note()));
        }
        audit.log(businessId, CurrentUser.id(), "ATTENDANCE", null, "SAVE",
                Map.of("date", date.toString(), "entries", entries.size()));
        return n;
    }

    @Transactional(readOnly = true)
    public MonthlySummary monthlySummary(Long businessId, String month) {
        access.require(businessId);
        YearMonth ym = parseMonth(month);
        Map<Long, Map<Integer, String>> marks = loadMarks(businessId, ym);
        List<MonthlyRow> rows = new ArrayList<>();
        for (Employee emp : employees.findByBusinessIdOrderByNameAsc(businessId)) {
            Map<Integer, String> days = marks.getOrDefault(emp.getId(), Map.of());
            if (!emp.isActive() && days.isEmpty()) continue;
            int p = 0, a = 0, l = 0, h = 0;
            for (String s : days.values()) {
                switch (s) {
                    case "PRESENT" -> p++;
                    case "ABSENT" -> a++;
                    case "LEAVE" -> l++;
                    case "HALF_DAY" -> h++;
                    default -> { }
                }
            }
            rows.add(new MonthlyRow(emp.getId(), emp.getEmployeeCode(), emp.getName(), p, a, l, h,
                    ym.lengthOfMonth() - days.size(), new TreeMap<>(days)));
        }
        return new MonthlySummary(ym.toString(), ym.lengthOfMonth(), rows);
    }

    // ---------------- Salary ----------------

    @Transactional(readOnly = true)
    public List<SalaryView> salaryList(Long businessId, String month) {
        access.requireManager(businessId);
        YearMonth ym = parseMonth(month);
        Map<Long, Employee> emps = employees.findByBusinessIdOrderByNameAsc(businessId).stream()
                .collect(Collectors.toMap(Employee::getId, e -> e));
        return salaries.findByBusinessIdAndSalaryMonth(businessId, ym.toString()).stream()
                .map(r -> {
                    Employee e = emps.get(r.getEmployeeId());
                    return new SalaryView(r, e != null ? e.getName() : "?", e != null ? e.getEmployeeCode() : null,
                            e != null ? e.getDesignation() : null);
                })
                .sorted((x, y) -> x.employeeName().compareToIgnoreCase(y.employeeName()))
                .toList();
    }

    /**
     * Creates salary records for all active employees for the month from attendance. Existing records with
     * no payment yet are recalculated (advances/deductions are kept); paid records are left untouched.
     */
    @Transactional
    public List<SalaryView> generate(Long businessId, String month) {
        access.requireManager(businessId);
        YearMonth ym = parseMonth(month);
        if (ym.isAfter(BusinessDates.thisMonth())) {
            throw ApiException.badRequest("Cannot generate salary for a future month");
        }
        Map<Long, Map<Integer, String>> marks = loadMarks(businessId, ym);
        int days = ym.lengthOfMonth();
        for (Employee e : employees.findByBusinessIdAndActiveTrueOrderByNameAsc(businessId)) {
            if (e.getJoiningDate() != null && e.getJoiningDate().isAfter(ym.atEndOfMonth())) continue;
            SalaryRecord r = salaries.findByBusinessIdAndEmployeeIdAndSalaryMonth(businessId, e.getId(), ym.toString())
                    .orElse(null);
            if (r != null && r.getAmountPaid().signum() > 0) continue;
            if (r == null) {
                r = new SalaryRecord();
                r.setBusinessId(businessId);
                r.setEmployeeId(e.getId());
                r.setSalaryMonth(ym.toString());
            }
            BigDecimal absent = BigDecimal.ZERO;
            for (String s : marks.getOrDefault(e.getId(), Map.of()).values()) {
                if ("ABSENT".equals(s)) absent = absent.add(BigDecimal.ONE);
                else if ("HALF_DAY".equals(s)) absent = absent.add(new BigDecimal("0.5"));
            }
            if (e.getJoiningDate() != null && e.getJoiningDate().isAfter(ym.atDay(1))) {
                absent = absent.add(BigDecimal.valueOf(e.getJoiningDate().getDayOfMonth() - 1L));
            }
            if (absent.compareTo(BigDecimal.valueOf(days)) > 0) absent = BigDecimal.valueOf(days);
            BigDecimal payable = BigDecimal.valueOf(days).subtract(absent);
            BigDecimal gross = e.getMonthlySalary().multiply(payable)
                    .divide(BigDecimal.valueOf(days), 2, RoundingMode.HALF_UP);
            r.setBaseSalary(e.getMonthlySalary());
            r.setDaysInMonth(days);
            r.setAbsentDays(absent);
            r.setPayableDays(payable);
            r.setGrossAmount(gross);
            recomputeNet(r);
            salaries.save(r);
        }
        audit.log(businessId, CurrentUser.id(), "SALARY", null, "GENERATE", Map.of("month", ym.toString()));
        return salaryList(businessId, ym.toString());
    }

    @Transactional
    public SalaryRecord updateSalary(Long businessId, Long id, BigDecimal advances, BigDecimal deductions, String notes) {
        access.requireManager(businessId);
        SalaryRecord r = salaries.findByIdAndBusinessId(id, businessId)
                .orElseThrow(() -> ApiException.notFound("Salary record"));
        r.setAdvances(advances);
        r.setDeductions(deductions);
        r.setNotes(blankToNull(notes));
        recomputeNet(r);
        if (r.getNetAmount().signum() < 0) {
            throw ApiException.badRequest("Advances and deductions exceed gross salary");
        }
        if (r.getAmountPaid().compareTo(r.getNetAmount()) > 0) {
            throw ApiException.badRequest("Net salary cannot be less than the amount already paid");
        }
        audit.log(businessId, CurrentUser.id(), "SALARY", r.getId(), "UPDATE",
                Map.of("advances", advances, "deductions", deductions));
        return r;
    }

    @Transactional
    public SalaryRecord paySalary(Long businessId, Long id, PaymentRequest req) {
        access.requireManager(businessId);
        SalaryRecord r = salaries.findByIdAndBusinessId(id, businessId)
                .orElseThrow(() -> ApiException.notFound("Salary record"));
        BigDecimal outstanding = r.getNetAmount().subtract(r.getAmountPaid());
        if (req.amount().compareTo(outstanding) > 0) {
            throw ApiException.badRequest("Amount exceeds the balance of " + outstanding);
        }
        jdbc.update("INSERT INTO do_salary_payments (business_id, salary_record_id, amount, paid_on, mode, reference, created_by) "
                        + "VALUES (?, ?, ?, ?, ?, ?, ?)",
                businessId, r.getId(), req.amount(), Date.valueOf(req.paidOn() != null ? req.paidOn() : BusinessDates.today()),
                req.mode(), blankToNull(req.reference()), CurrentUser.id());
        r.setAmountPaid(r.getAmountPaid().add(req.amount()));
        r.setStatus(r.getAmountPaid().compareTo(r.getNetAmount()) >= 0 ? "PAID" : "PARTIAL");
        audit.log(businessId, CurrentUser.id(), "SALARY", r.getId(), "PAYMENT", Map.of("amount", req.amount()));
        return r;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> salaryPayments(Long businessId, Long id) {
        access.requireManager(businessId);
        salaries.findByIdAndBusinessId(id, businessId).orElseThrow(() -> ApiException.notFound("Salary record"));
        return jdbc.queryForList("SELECT p.id, p.amount, p.paid_on AS \"paidOn\", p.mode, p.reference, "
                + "p.reversed_at AS \"reversedAt\", p.reversal_reason AS \"reversalReason\", u.display_name AS \"reversedBy\" "
                + "FROM do_salary_payments p LEFT JOIN do_users u ON u.id = p.reversed_by "
                + "WHERE p.salary_record_id = ? ORDER BY p.paid_on, p.id", id);
    }

    /** Fresh copy of one salary record (after a reversal changed it with SQL). */
    @Transactional(readOnly = true)
    public SalaryRecord salaryRecord(Long businessId, Long id) {
        access.requireManager(businessId);
        return salaries.findByIdAndBusinessId(id, businessId).orElseThrow(() -> ApiException.notFound("Salary record"));
    }

    // ---------------- helpers ----------------

    private static void recomputeNet(SalaryRecord r) {
        r.setNetAmount(r.getGrossAmount().subtract(r.getAdvances()).subtract(r.getDeductions()));
        if (r.getAmountPaid().signum() == 0) r.setStatus("UNPAID");
        else r.setStatus(r.getAmountPaid().compareTo(r.getNetAmount()) >= 0 ? "PAID" : "PARTIAL");
    }

    private Map<Long, Map<Integer, String>> loadMarks(Long businessId, YearMonth ym) {
        Map<Long, Map<Integer, String>> out = new HashMap<>();
        jdbc.query("SELECT employee_id, attendance_date, status FROM do_attendance "
                        + "WHERE business_id = ? AND attendance_date BETWEEN ? AND ?",
                rs -> {
                    out.computeIfAbsent(rs.getLong(1), k -> new HashMap<>())
                            .put(rs.getDate(2).toLocalDate().getDayOfMonth(), rs.getString(3));
                },
                businessId, Date.valueOf(ym.atDay(1)), Date.valueOf(ym.atEndOfMonth()));
        return out;
    }

    static YearMonth parseMonth(String month) {
        if (month == null || month.isBlank()) return BusinessDates.thisMonth();
        try {
            return YearMonth.parse(month);
        } catch (DateTimeParseException e) {
            throw ApiException.badRequest("Month must be in YYYY-MM format");
        }
    }
}
