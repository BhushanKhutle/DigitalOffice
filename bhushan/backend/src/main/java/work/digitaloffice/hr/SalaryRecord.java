package work.digitaloffice.hr;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import lombok.Getter;
import lombok.Setter;
import work.digitaloffice.common.BaseEntity;

@Entity
@Table(name = "do_salary_records")
@Getter
@Setter
public class SalaryRecord extends BaseEntity {

    private Long businessId;
    private Long employeeId;
    private String salaryMonth; // YYYY-MM
    private BigDecimal baseSalary = BigDecimal.ZERO;
    private Integer daysInMonth;
    private BigDecimal absentDays = BigDecimal.ZERO;
    private BigDecimal payableDays = BigDecimal.ZERO;
    private BigDecimal grossAmount = BigDecimal.ZERO;
    private BigDecimal advances = BigDecimal.ZERO;
    private BigDecimal deductions = BigDecimal.ZERO;
    private BigDecimal netAmount = BigDecimal.ZERO;
    private BigDecimal amountPaid = BigDecimal.ZERO;
    private String status = "UNPAID";
    private String notes;
}
