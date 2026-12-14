package work.digitaloffice.invoice;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {

    List<Invoice> findByBusinessIdOrderByInvoiceDateDescIdDesc(Long businessId);

    List<Invoice> findByBusinessIdAndOriginalInvoiceIdOrderByIdAsc(Long businessId, Long originalInvoiceId);

    @EntityGraph(attributePaths = "items")
    Optional<Invoice> findWithItemsByIdAndBusinessId(Long id, Long businessId);
}
