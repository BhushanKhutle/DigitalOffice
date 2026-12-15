package work.digitaloffice.purchase;

import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.repository.query.Param;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PurchaseRepository extends JpaRepository<Purchase, Long> {

    List<Purchase> findByBusinessIdOrderByPurchaseDateDescIdDesc(Long businessId);

    List<Purchase> findByBusinessIdAndSupplierIdOrderByPurchaseDateDescIdDesc(Long businessId, Long supplierId);

    @EntityGraph(attributePaths = "items")
    Optional<Purchase> findWithItemsByIdAndBusinessId(Long id, Long businessId);

    boolean existsByBusinessIdAndSupplierIdAndSupplierInvoiceNumberIgnoreCaseAndStatus(
            Long businessId, Long supplierId, String supplierInvoiceNumber, String status);

    @Query("select p from Purchase p where p.businessId = :businessId and "
                    + "(:supplierId is null or p.supplierId = :supplierId) and "
                    + "(:q is null or lower(coalesce(p.supplierInvoiceNumber, '')) like :q or "
                    + "exists (select s.id from Supplier s where s.id = p.supplierId "
                    + "and s.businessId = :businessId and lower(s.name) like :q))")
    Page<Purchase> searchPage(
            @Param("businessId") Long businessId,
            @Param("supplierId") Long supplierId,
            @Param("q") String q,
            Pageable pageable);

    /** Rows of [supplierId, totalPurchases, outstanding] for active purchases. */
    @Query("select p.supplierId, coalesce(sum(p.grandTotal), 0), coalesce(sum(p.grandTotal - p.amountPaid), 0) "
            + "from Purchase p where p.businessId = :businessId and p.status = 'RECORDED' group by p.supplierId")
    List<Object[]> totalsBySupplier(@Param("businessId") Long businessId);
}
