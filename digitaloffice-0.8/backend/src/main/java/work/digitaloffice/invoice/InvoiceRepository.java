package work.digitaloffice.invoice;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {

    List<Invoice> findByBusinessIdOrderByInvoiceDateDescIdDesc(Long businessId);

    List<Invoice> findByBusinessIdAndOriginalInvoiceIdOrderByIdAsc(Long businessId, Long originalInvoiceId);

    @EntityGraph(attributePaths = "items")
    Optional<Invoice> findWithItemsByIdAndBusinessId(Long id, Long businessId);

@Query("select i from Invoice i where i.businessId = :businessId and (:q is null or " +
            "lower(i.invoiceNumber) like :q or lower(coalesce(i.customerName, '')) like :q)")
    Page<Invoice> searchPage(
            @Param("businessId") Long businessId,
            @Param("q") String q,
            Pageable pageable
    );
}
