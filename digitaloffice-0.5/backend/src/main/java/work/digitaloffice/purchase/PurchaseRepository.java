package work.digitaloffice.purchase;

import java.util.List;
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

    /** Rows of [supplierId, totalPurchases, outstanding] for active purchases. */
    @Query("select p.supplierId, coalesce(sum(p.grandTotal), 0), coalesce(sum(p.grandTotal - p.amountPaid), 0) "
            + "from Purchase p where p.businessId = :businessId and p.status = 'RECORDED' group by p.supplierId")
    List<Object[]> totalsBySupplier(@Param("businessId") Long businessId);
}
