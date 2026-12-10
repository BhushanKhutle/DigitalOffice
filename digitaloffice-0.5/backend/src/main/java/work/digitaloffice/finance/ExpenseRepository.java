package work.digitaloffice.finance;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    List<Expense> findByBusinessIdAndExpenseDateBetweenOrderByExpenseDateDescIdDesc(Long businessId, LocalDate from,
                                                                                    LocalDate to);

    Optional<Expense> findByIdAndBusinessId(Long id, Long businessId);
}
