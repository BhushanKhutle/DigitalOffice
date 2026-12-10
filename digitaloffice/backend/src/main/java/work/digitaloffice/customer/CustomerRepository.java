package work.digitaloffice.customer;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CustomerRepository extends JpaRepository<Customer, Long> {

    List<Customer> findByBusinessIdOrderByNameAsc(Long businessId);

    Optional<Customer> findByIdAndBusinessId(Long id, Long businessId);
}
