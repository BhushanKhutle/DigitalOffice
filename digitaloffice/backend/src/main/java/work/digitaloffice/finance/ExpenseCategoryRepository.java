package work.digitaloffice.finance;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ExpenseCategoryRepository extends JpaRepository<ExpenseCategory, Long> {

    List<ExpenseCategory> findByBusinessIdOrderByNameAsc(Long businessId);

    boolean existsByBusinessIdAndNameIgnoreCase(Long businessId, String name);
}
