package work.digitaloffice.repository;
import work.digitaloffice.entity.Customer; import org.springframework.data.jpa.repository.JpaRepository;
public interface CustomerRepository extends JpaRepository<Customer,Long> { long count(); }
