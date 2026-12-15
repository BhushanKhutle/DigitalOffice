package work.digitaloffice.quotation;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface QuotationRepository extends JpaRepository<Quotation, Long> {

    List<Quotation> findByBusinessIdOrderByQuotationDateDescIdDesc(Long businessId);

    @EntityGraph(attributePaths = "items")
    Optional<Quotation> findWithItemsByIdAndBusinessId(Long id, Long businessId);

@Query("select q from Quotation q where q.businessId = :businessId and (:q is null or " +
            "lower(q.quotationNumber) like :q or lower(coalesce(q.customerName, '')) like :q)")
    Page<Quotation> searchPage(
            @Param("businessId") Long businessId,
            @Param("q") String q,
            Pageable pageable
    );
}
