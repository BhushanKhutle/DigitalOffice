package work.digitaloffice.finance;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SaleRepository extends JpaRepository<Sale, Long> {

    List<Sale> findByBusinessIdAndSaleDateBetweenOrderBySaleDateDescIdDesc(Long businessId, LocalDate from, LocalDate to);

    Optional<Sale> findByIdAndBusinessId(Long id, Long businessId);
}
