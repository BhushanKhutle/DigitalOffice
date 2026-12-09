package work.digitaloffice.repository;
import work.digitaloffice.entity.Product; import org.springframework.data.jpa.repository.JpaRepository;
public interface ProductRepository extends JpaRepository<Product,Long> { long count(); long countByStockQuantityLessThanEqual(int quantity); }
