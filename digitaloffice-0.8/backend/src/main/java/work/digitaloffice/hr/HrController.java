package work.digitaloffice.hr;

import static work.digitaloffice.common.Validation.blankToNull;

import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.domain.Page;
import work.digitaloffice.common.PageQuery;
import work.digitaloffice.common.PageResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.PaymentReversalService;
import work.digitaloffice.hr.HrDtos.AttendanceDay;
import work.digitaloffice.hr.HrDtos.AttendanceRequest;
import work.digitaloffice.hr.HrDtos.EmployeeRequest;
import work.digitaloffice.hr.HrDtos.MonthlySummary;
import work.digitaloffice.hr.HrDtos.SalaryUpdateRequest;
import work.digitaloffice.hr.HrDtos.SalaryView;
import work.digitaloffice.invoice.InvoiceDtos.PaymentRequest;

@RestController
@RequestMapping("/api/businesses/{businessId}")
public class HrController {

    private final EmployeeRepository employees;
    private final HrService hr;
    private final BusinessAccessService access;
    private final PaymentReversalService reversals;

    public HrController(EmployeeRepository employees, HrService hr, BusinessAccessService access,
                        PaymentReversalService reversals) {
        this.employees = employees;
        this.hr = hr;
        this.access = access;
        this.reversals = reversals;
    }

    // ---------------- Employees ----------------

    @GetMapping("/employees")
    @Transactional(readOnly = true)
    public List<Employee> employees(@PathVariable Long businessId) {
        boolean staff = access.isStaff(businessId);
        List<Employee> list = employees.findByBusinessIdOrderByNameAsc(businessId);
        // Staff can see the employee list (to mark attendance) but not salaries.
        return staff ? list.stream().map(HrController::withoutSalary).toList() : list;
    }

    @GetMapping("/employees/page")
    @Transactional(readOnly = true)
    public PageResult<Employee> employeesPage(
            @PathVariable Long businessId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size,
            @RequestParam(required = false) String q) {

        boolean staff = access.isStaff(businessId);

        Page<Employee> result = employees.searchPage(
                businessId,
                PageQuery.search(q),
                PageQuery.of(page, size, "name:asc", "id:asc"));

        List<Employee> content = staff
                ? result.getContent().stream().map(HrController::withoutSalary).toList()
                : result.getContent();

        return new PageResult<>(content, result.getNumber(), result.getSize(),
                result.getTotalElements(), result.getTotalPages());
    }

    private static Employee withoutSalary(Employee e) {
        Employee c = new Employee();
        c.setId(e.getId());
        c.setBusinessId(e.getBusinessId());
        c.setEmployeeCode(e.getEmployeeCode());
        c.setName(e.getName());
        c.setDesignation(e.getDesignation());
        c.setJoiningDate(e.getJoiningDate());
        c.setActive(e.isActive());
        c.setMonthlySalary(null);
        return c;
    }

    @PostMapping("/employees")
    @Transactional
    public Employee create(@PathVariable Long businessId, @Valid @RequestBody EmployeeRequest req) {
        access.requireManager(businessId);
        Employee e = new Employee();
        e.setBusinessId(businessId);
        apply(e, req);
        return employees.save(e);
    }

    @PutMapping("/employees/{id}")
    @Transactional
    public Employee update(@PathVariable Long businessId, @PathVariable Long id, @Valid @RequestBody EmployeeRequest req) {
        access.requireManager(businessId);
        Employee e = employees.findByIdAndBusinessId(id, businessId).orElseThrow(() -> ApiException.notFound("Employee"));
        apply(e, req);
        return e;
    }

    // ---------------- Attendance ----------------

    @GetMapping("/attendance")
    public List<AttendanceDay> attendance(@PathVariable Long businessId,
                                          @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return hr.attendanceForDate(businessId, date);
    }

    @PutMapping("/attendance")
    public Map<String, Integer> saveAttendance(@PathVariable Long businessId, @Valid @RequestBody AttendanceRequest req) {
        return Map.of("saved", hr.saveAttendance(businessId, req.date(), req.entries()));
    }

    @GetMapping("/attendance/summary")
    public MonthlySummary summary(@PathVariable Long businessId, @RequestParam(required = false) String month) {
        return hr.monthlySummary(businessId, month);
    }

    // ---------------- Salary ----------------

    @GetMapping("/salaries")
    public List<SalaryView> salaries(@PathVariable Long businessId, @RequestParam(required = false) String month) {
        return hr.salaryList(businessId, month);
    }

    @PostMapping("/salaries/generate")
    public List<SalaryView> generate(@PathVariable Long businessId, @RequestParam(required = false) String month) {
        return hr.generate(businessId, month);
    }

    @PutMapping("/salaries/{id}")
    public SalaryRecord updateSalary(@PathVariable Long businessId, @PathVariable Long id,
                                     @Valid @RequestBody SalaryUpdateRequest req) {
        return hr.updateSalary(businessId, id, req.advances(), req.deductions(), req.notes());
    }

    @PostMapping("/salaries/{id}/payments")
    public SalaryRecord pay(@PathVariable Long businessId, @PathVariable Long id, @Valid @RequestBody PaymentRequest req) {
        return hr.paySalary(businessId, id, req);
    }

    @GetMapping("/salaries/{id}/payments")
    public List<Map<String, Object>> payments(@PathVariable Long businessId, @PathVariable Long id) {
        return hr.salaryPayments(businessId, id);
    }

    /** OWNER/ADMIN: reverse a wrongly recorded salary payment. */
    @PostMapping("/salaries/{id}/payments/{paymentId}/reverse")
    public SalaryRecord reversePayment(@PathVariable Long businessId, @PathVariable Long id, @PathVariable Long paymentId,
                                       @Valid @RequestBody PaymentReversalService.ReverseRequest req) {
        reversals.reverseSalaryPayment(businessId, id, paymentId, req.reason());
        return hr.salaryRecord(businessId, id);
    }

    private static void apply(Employee e, EmployeeRequest r) {
        e.setEmployeeCode(blankToNull(r.employeeCode()));
        e.setName(r.name().trim());
        e.setPhone(blankToNull(r.phone()));
        e.setEmail(blankToNull(r.email()));
        e.setDesignation(blankToNull(r.designation()));
        e.setJoiningDate(r.joiningDate());
        e.setMonthlySalary(r.monthlySalary());
        if (r.active() != null) e.setActive(r.active());
    }
}
