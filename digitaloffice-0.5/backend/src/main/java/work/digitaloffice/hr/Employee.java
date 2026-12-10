package work.digitaloffice.hr;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;
import work.digitaloffice.common.BaseEntity;

@Entity
@Table(name = "do_employees")
@Getter
@Setter
public class Employee extends BaseEntity {

    private Long businessId;
    private String employeeCode;
    private String name;
    private String phone;
    private String email;
    private String designation;
    private LocalDate joiningDate;
    private BigDecimal monthlySalary = BigDecimal.ZERO;
    private boolean active = true;
}
