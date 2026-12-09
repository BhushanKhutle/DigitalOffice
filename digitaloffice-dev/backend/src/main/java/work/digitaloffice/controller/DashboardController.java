package work.digitaloffice.controller;
import work.digitaloffice.repository.*; import org.springframework.web.bind.annotation.*; import java.util.Map;
@RestController @RequestMapping("/api/dashboard")
public class DashboardController {
 private final CustomerRepository customers; private final ProductRepository products;
 public DashboardController(CustomerRepository c,ProductRepository p){customers=c;products=p;}
 @GetMapping public Map<String,Long> summary(){return Map.of("customers",customers.count(),"products",products.count(),"lowStock",products.countByStockQuantityLessThanEqual(5));}
}
