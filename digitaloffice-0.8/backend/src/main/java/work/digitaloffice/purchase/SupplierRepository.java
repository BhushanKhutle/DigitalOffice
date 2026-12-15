package work.digitaloffice.purchase;

import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SupplierRepository extends JpaRepository<Supplier, Long> {

    List<Supplier> findByBusinessIdOrderByNameAsc(Long businessId);

    Optional<Supplier> findByIdAndBusinessId(Long id, Long businessId);

    @Query("select s from Supplier s where s.businessId = :businessId and "
            + "(:q is null or lower(s.name) like :q or "
            + "lower(coalesce(s.gstin, '')) like :q or "
            + "lower(coalesce(s.phone, '')) like :q)")
    Page<Supplier> searchPage(
            @Param("businessId") Long businessId,
            @Param("q") String q,
            Pageable pageable);
}
