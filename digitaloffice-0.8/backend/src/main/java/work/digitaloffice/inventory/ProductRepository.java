package work.digitaloffice.inventory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProductRepository extends JpaRepository<Product, Long> {

    List<Product> findByBusinessIdOrderByNameAsc(Long businessId);

    Optional<Product> findByIdAndBusinessId(Long id, Long businessId);

@Query("select p from Product p where p.businessId = :businessId and (:q is null or " +
            "lower(p.name) like :q or lower(coalesce(p.sku, '')) like :q or " +
            "lower(coalesce(p.barcode, '')) like :q or lower(coalesce(p.hsnSac, '')) like :q)")
    Page<Product> searchPage(
            @Param("businessId") Long businessId,
            @Param("q") String q,
            Pageable pageable
    );

}
