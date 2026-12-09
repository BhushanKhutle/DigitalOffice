package work.digitaloffice.controller;
import work.digitaloffice.entity.Product; import work.digitaloffice.repository.ProductRepository; import jakarta.validation.Valid; import org.springframework.http.HttpStatus; import org.springframework.web.bind.annotation.*; import org.springframework.web.server.ResponseStatusException; import java.util.List;
@RestController @RequestMapping("/api/products")
public class ProductController {
 private final ProductRepository repo; public ProductController(ProductRepository repo){this.repo=repo;}
 @GetMapping public List<Product> all(){return repo.findAll();}
 @PostMapping @ResponseStatus(HttpStatus.CREATED) public Product create(@Valid @RequestBody Product p){return repo.save(p);}
 @GetMapping("/{id}") public Product get(@PathVariable Long id){return repo.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Product not found"));}
 @PutMapping("/{id}") public Product update(@PathVariable Long id,@Valid @RequestBody Product in){Product p=get(id);p.setName(in.getName());p.setSku(in.getSku());p.setCategory(in.getCategory());p.setUnitPrice(in.getUnitPrice());p.setStockQuantity(in.getStockQuantity());return repo.save(p);}
 @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(@PathVariable Long id){if(!repo.existsById(id))throw new ResponseStatusException(HttpStatus.NOT_FOUND);repo.deleteById(id);}
}
