package work.digitaloffice.inventory;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface StockMovementRepository extends JpaRepository<StockMovement, Long> {

    List<StockMovement> findByBusinessIdAndProductIdOrderByMovementDateDescIdDesc(Long businessId, Long productId);

    List<StockMovement> findByBusinessIdAndReferenceTypeAndReferenceId(Long businessId, String referenceType, Long referenceId);

    /** Rows of [productId (Long), balance (BigDecimal)]. */
    @Query("select m.productId, coalesce(sum(m.quantity), 0) from StockMovement m "
            + "where m.businessId = :businessId group by m.productId")
    List<Object[]> balancesByProduct(@Param("businessId") Long businessId);
}
