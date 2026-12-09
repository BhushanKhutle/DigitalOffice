package work.digitaloffice.controller;
import work.digitaloffice.entity.Customer; import work.digitaloffice.repository.CustomerRepository; import jakarta.validation.Valid; import org.springframework.http.HttpStatus; import org.springframework.web.bind.annotation.*; import org.springframework.web.server.ResponseStatusException; import java.util.List;
@RestController @RequestMapping("/api/customers")
public class CustomerController {
 private final CustomerRepository repo; public CustomerController(CustomerRepository repo){this.repo=repo;}
 @GetMapping public List<Customer> all(){return repo.findAll();}
 @PostMapping @ResponseStatus(HttpStatus.CREATED) public Customer create(@Valid @RequestBody Customer c){return repo.save(c);}
 @GetMapping("/{id}") public Customer get(@PathVariable Long id){return repo.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Customer not found"));}
 @PutMapping("/{id}") public Customer update(@PathVariable Long id,@Valid @RequestBody Customer input){Customer c=get(id); c.setName(input.getName());c.setEmail(input.getEmail());c.setPhone(input.getPhone());c.setGstin(input.getGstin());c.setAddress(input.getAddress());return repo.save(c);}
 @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(@PathVariable Long id){if(!repo.existsById(id))throw new ResponseStatusException(HttpStatus.NOT_FOUND);repo.deleteById(id);}
}
