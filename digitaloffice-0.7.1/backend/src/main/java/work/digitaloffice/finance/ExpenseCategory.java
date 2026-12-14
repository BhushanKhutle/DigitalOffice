package work.digitaloffice.finance;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import work.digitaloffice.common.BaseEntity;

@Entity
@Table(name = "do_expense_categories")
@Getter
@Setter
public class ExpenseCategory extends BaseEntity {

    private Long businessId;
    private String name;
}
