package work.digitaloffice.customer;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CustomerRepository extends JpaRepository<Customer, Long> {

    List<Customer> findByBusinessIdOrderByNameAsc(Long businessId);

    Optional<Customer> findByIdAndBusinessId(Long id, Long businessId);

@Query("select c from Customer c where c.businessId = :businessId and (:q is null or " +
            "lower(c.name) like :q or lower(coalesce(c.gstin, '')) like :q or lower(coalesce(c.phone, '')) like :q)")
    Page<Customer> searchPage(
            @Param("businessId") Long businessId,
            @Param("q") String q,
            Pageable pageable
    );

}
