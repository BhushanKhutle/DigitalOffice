package work.digitaloffice.inventory;

import static work.digitaloffice.common.Validation.blankToNull;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.security.CurrentUser;

@RestController
@RequestMapping("/api/businesses/{businessId}")
public class InventoryController {

    public record ProductRequest(
            @NotBlank @Size(max = 200) String name,
            @Size(max = 60) String sku,
            @Size(max = 60) String barcode,
            @Pattern(regexp = "^$|^[0-9]{4,8}$", message = "HSN/SAC must be 4-8 digits") String hsnSac,
            @Size(max = 20) String unit,
            @NotNull @DecimalMin("0") BigDecimal salePrice,
            @DecimalMin("0") BigDecimal purchasePrice,
            @NotNull @DecimalMin("0") @DecimalMax("100") BigDecimal taxRate,
            @DecimalMin("0") BigDecimal lowStockThreshold,
            boolean service,
            Boolean active,
            @DecimalMin("0") BigDecimal openingStock,
            Long categoryId) {}

    public record CategoryRequest(@NotBlank @Size(max = 100) String name) {}

    public record StockMovementRequest(
            @NotNull Long productId,
            @NotBlank @Pattern(regexp = "OPENING|IN|OUT|ADJUSTMENT") String type,
            @NotNull BigDecimal quantity,
            LocalDate movementDate,
            @Size(max = 500) String note) {}

    public record ProductView(Product product, BigDecimal stock, boolean lowStock) {}

    private final ProductRepository products;
    private final StockMovementRepository movements;
    private final StockService stock;
    private final BusinessAccessService access;
    private final ProductCategoryRepository categories;

    public InventoryController(ProductRepository products, StockMovementRepository movements, StockService stock,
                               BusinessAccessService access, ProductCategoryRepository categories) {
        this.products = products;
        this.movements = movements;
        this.stock = stock;
        this.access = access;
        this.categories = categories;
    }

    @GetMapping("/product-categories")
    @Transactional(readOnly = true)
    public List<ProductCategory> listCategories(@PathVariable Long businessId) {
        access.require(businessId);
        return categories.findByBusinessIdOrderByNameAsc(businessId);
    }

    @PostMapping("/product-categories")
    @Transactional
    public ProductCategory createCategory(@PathVariable Long businessId, @Valid @RequestBody CategoryRequest req) {
        access.require(businessId);
        String name = req.name().trim();
        if (categories.existsByBusinessIdAndNameIgnoreCase(businessId, name)) {
            throw ApiException.conflict("Category '" + name + "' already exists");
        }
        ProductCategory c = new ProductCategory();
        c.setBusinessId(businessId);
        c.setName(name);
        return categories.save(c);
    }

    @PutMapping("/product-categories/{categoryId}")
    @Transactional
    public ProductCategory renameCategory(@PathVariable Long businessId, @PathVariable Long categoryId,
                                          @Valid @RequestBody CategoryRequest req) {
        access.require(businessId);
        ProductCategory c = categories.findByIdAndBusinessId(categoryId, businessId)
                .orElseThrow(() -> ApiException.notFound("Category"));
        c.setName(req.name().trim());
        return c;
    }

    @GetMapping("/products")
    @Transactional(readOnly = true)
    public List<ProductView> list(@PathVariable Long businessId) {
        access.require(businessId);
        Map<Long, BigDecimal> balances = stock.balances(businessId);
        return products.findByBusinessIdOrderByNameAsc(businessId).stream().map(p -> {
            BigDecimal qty = balances.getOrDefault(p.getId(), BigDecimal.ZERO);
            boolean low = !p.isService() && qty.compareTo(p.getLowStockThreshold()) <= 0
                    && p.getLowStockThreshold().signum() > 0;
            return new ProductView(p, qty, low);
        }).toList();
    }

    @PostMapping("/products")
    @Transactional
    public Product create(@PathVariable Long businessId, @Valid @RequestBody ProductRequest req) {
        access.require(businessId);
        Product p = new Product();
        p.setBusinessId(businessId);
        apply(p, req);
        p.setCategoryId(checkedCategory(businessId, req.categoryId()));
        p = products.save(p);
        if (!p.isService() && req.openingStock() != null && req.openingStock().signum() > 0) {
            stock.record(businessId, p.getId(), StockService.OPENING, req.openingStock(), LocalDate.now(),
                    "Opening stock", "MANUAL", null, CurrentUser.id());
        }
        return p;
    }

    @PutMapping("/products/{productId}")
    @Transactional
    public Product update(@PathVariable Long businessId, @PathVariable Long productId,
                          @Valid @RequestBody ProductRequest req) {
        access.require(businessId);
        Product p = products.findByIdAndBusinessId(productId, businessId)
                .orElseThrow(() -> ApiException.notFound("Product"));
        apply(p, req);
        p.setCategoryId(checkedCategory(businessId, req.categoryId()));
        return p;
    }

    private Long checkedCategory(Long businessId, Long categoryId) {
        if (categoryId == null) return null;
        return categories.findByIdAndBusinessId(categoryId, businessId)
                .orElseThrow(() -> ApiException.notFound("Category")).getId();
    }

    @GetMapping("/products/{productId}/movements")
    @Transactional(readOnly = true)
    public List<StockMovement> history(@PathVariable Long businessId, @PathVariable Long productId) {
        access.require(businessId);
        return movements.findByBusinessIdAndProductIdOrderByMovementDateDescIdDesc(businessId, productId);
    }

    @PostMapping("/stock-movements")
    @Transactional
    public StockMovement move(@PathVariable Long businessId, @Valid @RequestBody StockMovementRequest req) {
        access.require(businessId);
        Product p = products.findByIdAndBusinessId(req.productId(), businessId)
                .orElseThrow(() -> ApiException.notFound("Product"));
        if (p.isService()) {
            throw ApiException.badRequest("Services do not carry stock");
        }
        return stock.record(businessId, p.getId(), req.type(), req.quantity(), req.movementDate(),
                blankToNull(req.note()), "MANUAL", null, CurrentUser.id());
    }

    private static void apply(Product p, ProductRequest r) {
        p.setName(r.name().trim());
        p.setSku(blankToNull(r.sku()));
        p.setBarcode(blankToNull(r.barcode()));
        p.setHsnSac(blankToNull(r.hsnSac()));
        String unit = blankToNull(r.unit());
        p.setUnit(unit == null ? "NOS" : unit.toUpperCase());
        p.setSalePrice(r.salePrice());
        p.setPurchasePrice(r.purchasePrice() == null ? BigDecimal.ZERO : r.purchasePrice());
        p.setTaxRate(r.taxRate());
        p.setLowStockThreshold(r.lowStockThreshold() == null ? BigDecimal.ZERO : r.lowStockThreshold());
        p.setService(r.service());
        if (r.active() != null) p.setActive(r.active());
    }
}
