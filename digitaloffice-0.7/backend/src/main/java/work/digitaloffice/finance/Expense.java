package work.digitaloffice.finance;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;
import work.digitaloffice.common.BaseEntity;

@Entity
@Table(name = "do_expenses")
@Getter
@Setter
public class Expense extends BaseEntity {

    private Long businessId;
    private LocalDate expenseDate;
    private BigDecimal amount;
    private String paymentMode;
    private String category;
    private String description;
}
