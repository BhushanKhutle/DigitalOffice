package work.digitaloffice.hr;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public final class HrDtos {

    private HrDtos() {}

    public static final String ATTENDANCE_STATUS = "PRESENT|ABSENT|LEAVE|HALF_DAY";

    public record EmployeeRequest(
            @Size(max = 30) String employeeCode,
            @NotBlank @Size(max = 200) String name,
            @Size(max = 20) String phone,
            @Email @Size(max = 320) String email,
            @Size(max = 100) String designation,
            LocalDate joiningDate,
            @NotNull @DecimalMin("0") BigDecimal monthlySalary,
            Boolean active) {}

    public record AttendanceEntry(@NotNull Long employeeId,
                                  @NotBlank @Pattern(regexp = ATTENDANCE_STATUS) String status,
                                  @Size(max = 200) String note) {}

    public record AttendanceRequest(@NotNull LocalDate date, @NotEmpty List<@Valid AttendanceEntry> entries) {}

    public record AttendanceDay(Long employeeId, String status, String note) {}

    public record MonthlyRow(Long employeeId, String employeeCode, String name, int present, int absent, int leave,
                             int halfDay, int unmarked, Map<Integer, String> days) {}

    public record MonthlySummary(String month, int daysInMonth, List<MonthlyRow> rows) {}

    public record SalaryUpdateRequest(@NotNull @DecimalMin("0") BigDecimal advances,
                                      @NotNull @DecimalMin("0") BigDecimal deductions,
                                      @Size(max = 500) String notes) {}

    public record SalaryView(SalaryRecord record, String employeeName, String employeeCode, String designation) {}
}
