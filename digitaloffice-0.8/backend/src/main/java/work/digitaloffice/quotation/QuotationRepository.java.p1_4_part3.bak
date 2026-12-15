package work.digitaloffice.quotation;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface QuotationRepository extends JpaRepository<Quotation, Long> {

    List<Quotation> findByBusinessIdOrderByQuotationDateDescIdDesc(Long businessId);

    @EntityGraph(attributePaths = "items")
    Optional<Quotation> findWithItemsByIdAndBusinessId(Long id, Long businessId);
}
