package work.digitaloffice.inventory;
import org.springframework.data.domain.Page;
import org.springframework.web.bind.annotation.RequestParam;
import work.digitaloffice.common.PageQuery;
import work.digitaloffice.common.PageResult;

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
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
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
import work.digitaloffice.common.BusinessDates;
import work.digitaloffice.common.ImportResult;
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

    /** One spreadsheet row. All fields optional at this level; checked row by row so one bad row doesn't stop the rest. */
    public record ImportProduct(String name, String sku, String barcode, String hsnSac, String unit, BigDecimal salePrice,
                                BigDecimal purchasePrice, BigDecimal taxRate, BigDecimal lowStockThreshold, Boolean service,
                                BigDecimal openingStock, String category) {}

    /**
     * updateExisting: update matching products (otherwise they are skipped).
     * setStock: for matching products, bring stock to the file's quantity with an ADJUSTMENT movement
     * (the stock ledger is kept; the balance is never overwritten directly).
     */
    public record ProductImportRequest(@NotNull @Size(max = 5000, message = "At most 5000 rows per import") List<ImportProduct> rows,
                                       boolean updateExisting, boolean setStock) {}

    private static final java.util.regex.Pattern HSN = java.util.regex.Pattern.compile("^[0-9]{4,8}$");

    public record StockMovementRequest(
            @NotNull Long productId,
            @NotBlank @Pattern(regexp = "OPENING|IN|OUT|ADJUSTMENT") String type,
            @NotNull BigDecimal quantity,
            LocalDate movementDate,
            @Size(max = 500) String note,
            /* owner only: allow the balance to go below zero; mandatory reason */
            @Size(max = 500) String overrideReason) {}

    public record ProductView(Product product, BigDecimal stock, boolean lowStock) {}

    /**
     * Staff without financial permission must not see cost prices. Returns a detached copy with
     * purchasePrice removed (the entity itself is never modified).
     */
    private static Product withoutCost(Product p) {
        Product c = new Product();
        c.setId(p.getId());
        c.setBusinessId(p.getBusinessId());
        c.setCategoryId(p.getCategoryId());
        c.setName(p.getName());
        c.setSku(p.getSku());
        c.setBarcode(p.getBarcode());
        c.setHsnSac(p.getHsnSac());
        c.setUnit(p.getUnit());
        c.setSalePrice(p.getSalePrice());
        c.setPurchasePrice(null);
        c.setTaxRate(p.getTaxRate());
        c.setLowStockThreshold(p.getLowStockThreshold());
        c.setService(p.isService());
        c.setActive(p.isActive());
        return c;
    }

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
        boolean fin = access.canViewFinancials(businessId);
        Map<Long, BigDecimal> balances = stock.balances(businessId);
        return products.findByBusinessIdOrderByNameAsc(businessId).stream().map(p -> {
            BigDecimal qty = balances.getOrDefault(p.getId(), BigDecimal.ZERO);
            boolean low = !p.isService() && qty.compareTo(p.getLowStockThreshold()) <= 0
                    && p.getLowStockThreshold().signum() > 0;
            return new ProductView(fin ? p : withoutCost(p), qty, low);
        }).toList();
    }

    @PostMapping("/products")
    @Transactional
    public Product create(@PathVariable Long businessId, @Valid @RequestBody ProductRequest req) {
        access.require(businessId);
        boolean fin = access.canViewFinancials(businessId);
        Product p = new Product();
        p.setBusinessId(businessId);
        apply(p, req);
        if (!fin) p.setPurchasePrice(BigDecimal.ZERO); // staff cannot set cost prices
        p.setCategoryId(checkedCategory(businessId, req.categoryId()));
        p = products.save(p);
        if (!p.isService() && req.openingStock() != null && req.openingStock().signum() > 0) {
            stock.record(businessId, p.getId(), StockService.OPENING, req.openingStock(), BusinessDates.today(),
                    "Opening stock", "MANUAL", null, CurrentUser.id());
        }
        return fin ? p : withoutCost(p);
    }

    @PutMapping("/products/{productId}")
    @Transactional
    public Product update(@PathVariable Long businessId, @PathVariable Long productId,
                          @Valid @RequestBody ProductRequest req) {
        access.require(businessId);
        boolean fin = access.canViewFinancials(businessId);
        Product p = products.findByIdAndBusinessId(productId, businessId)
                .orElseThrow(() -> ApiException.notFound("Product"));
        BigDecimal cost = p.getPurchasePrice();
        apply(p, req);
        if (!fin) p.setPurchasePrice(cost); // staff edits never change (or reveal) the cost price
        p.setCategoryId(checkedCategory(businessId, req.categoryId()));
        return fin ? p : withoutCost(p);
    }

    /**
     * Bulk import from Excel/CSV. Existing products are matched by SKU (or by name when the row has no SKU):
     * skipped by default, or updated when updateExisting=true (stock is never changed for existing products).
     * New products get their opening stock as an OPENING movement. Unknown categories are created.
     */
    @PostMapping("/products/import")
    @Transactional
    public ImportResult importProducts(@PathVariable Long businessId, @Valid @RequestBody ProductImportRequest req) {
        access.requireManager(businessId);
        Long userId = CurrentUser.id();
        Map<String, Product> bySku = new HashMap<>();
        Map<String, Product> byName = new HashMap<>();
        for (Product p : products.findByBusinessIdOrderByNameAsc(businessId)) {
            if (p.getSku() != null) bySku.put(p.getSku().toUpperCase(Locale.ROOT), p);
            byName.putIfAbsent(p.getName().toLowerCase(Locale.ROOT), p);
        }
        Map<String, Long> cats = new HashMap<>();
        categories.findByBusinessIdOrderByNameAsc(businessId).forEach(c -> cats.put(c.getName().toLowerCase(Locale.ROOT), c.getId()));
        Map<Long, BigDecimal> balances = req.setStock() ? new HashMap<>(stock.balances(businessId)) : Map.of();

        int created = 0, updated = 0, skipped = 0;
        List<ImportResult.RowError> errors = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < req.rows().size(); i++) {
            ImportProduct r = req.rows().get(i);
            String problem = checkImportRow(r);
            if (problem != null) {
                errors.add(new ImportResult.RowError(i, problem));
                continue;
            }
            String sku = blankToNull(r.sku());
            String name = r.name().trim();
            String key = sku != null ? "S:" + sku.toUpperCase(Locale.ROOT) : "N:" + name.toLowerCase(Locale.ROOT);
            if (!seen.add(key)) {
                errors.add(new ImportResult.RowError(i, "Duplicate of an earlier row in this file (" + (sku != null ? "SKU " + sku : name) + ")"));
                continue;
            }
            // Match by SKU; otherwise by name (also when the file has a SKU but the saved product has none yet).
            Product existing = sku != null ? bySku.get(sku.toUpperCase(Locale.ROOT)) : null;
            if (existing == null) {
                Product byN = byName.get(name.toLowerCase(Locale.ROOT));
                if (byN != null && (sku == null || byN.getSku() == null)) existing = byN;
            }
            Long categoryId = resolveCategory(businessId, r.category(), cats);
            if (existing != null) {
                if (!req.updateExisting()) {
                    skipped++;
                    continue;
                }
                String oldSku = existing.getSku();
                apply(existing, mergedRequest(r, existing));
                if (categoryId != null) existing.setCategoryId(categoryId);
                if (existing.getSku() != null && !existing.getSku().equalsIgnoreCase(oldSku == null ? "" : oldSku)) {
                    bySku.put(existing.getSku().toUpperCase(Locale.ROOT), existing);
                }
                if (req.setStock() && !existing.isService() && r.openingStock() != null) {
                    BigDecimal current = balances.getOrDefault(existing.getId(), BigDecimal.ZERO);
                    BigDecimal diff = r.openingStock().subtract(current);
                    if (diff.signum() != 0) {
                        // Target quantity is never negative (validated), so this cannot trip the negative-stock rule.
                        stock.record(businessId, existing.getId(), StockService.ADJUSTMENT, diff, BusinessDates.today(),
                                "Stock set to " + r.openingStock().stripTrailingZeros().toPlainString() + " by Excel import",
                                "IMPORT", null, userId);
                        balances.put(existing.getId(), r.openingStock());
                    }
                }
                updated++;
                continue;
            }
            Product p = new Product();
            p.setBusinessId(businessId);
            apply(p, mergedRequest(r, null));
            p.setCategoryId(categoryId);
            p = products.save(p);
            if (!p.isService() && r.openingStock() != null && r.openingStock().signum() > 0) {
                stock.record(businessId, p.getId(), StockService.OPENING, r.openingStock(), BusinessDates.today(),
                        "Opening stock (import)", "IMPORT", null, userId);
            }
            if (p.getSku() != null) bySku.put(p.getSku().toUpperCase(Locale.ROOT), p);
            byName.putIfAbsent(p.getName().toLowerCase(Locale.ROOT), p);
            created++;
        }
        return new ImportResult(created, updated, skipped, errors);
    }

    private static String checkImportRow(ImportProduct r) {
        if (r.name() == null || r.name().isBlank()) return "Name is required";
        if (r.name().trim().length() > 200) return "Name is longer than 200 characters";
        if (r.salePrice() == null) return "Sale price is required";
        if (r.salePrice().signum() < 0) return "Sale price cannot be negative";
        if (r.taxRate() == null) return "GST % is required";
        if (r.taxRate().signum() < 0 || r.taxRate().compareTo(BigDecimal.valueOf(100)) > 0) return "GST % must be between 0 and 100";
        if (r.purchasePrice() != null && r.purchasePrice().signum() < 0) return "Purchase price cannot be negative";
        if (r.lowStockThreshold() != null && r.lowStockThreshold().signum() < 0) return "Low-stock level cannot be negative";
        if (r.openingStock() != null && r.openingStock().signum() < 0) return "Opening stock cannot be negative";
        String hsn = blankToNull(r.hsnSac());
        if (hsn != null && !HSN.matcher(hsn).matches()) return "HSN/SAC must be 4-8 digits";
        if (r.sku() != null && r.sku().trim().length() > 60) return "SKU is longer than 60 characters";
        if (r.barcode() != null && r.barcode().trim().length() > 60) return "Barcode is longer than 60 characters";
        if (r.unit() != null && r.unit().trim().length() > 20) return "Unit is longer than 20 characters";
        if (r.category() != null && r.category().trim().length() > 100) return "Category is longer than 100 characters";
        return null;
    }

    /** Builds a ProductRequest from an import row; for updates, missing optional values keep the current value. */
    private static ProductRequest mergedRequest(ImportProduct r, Product cur) {
        return new ProductRequest(
                r.name().trim(),
                r.sku() != null ? r.sku() : cur != null ? cur.getSku() : null,
                r.barcode() != null ? r.barcode() : cur != null ? cur.getBarcode() : null,
                r.hsnSac() != null ? r.hsnSac() : cur != null ? cur.getHsnSac() : null,
                r.unit() != null ? r.unit() : cur != null ? cur.getUnit() : null,
                r.salePrice(),
                r.purchasePrice() != null ? r.purchasePrice() : cur != null ? cur.getPurchasePrice() : null,
                r.taxRate(),
                r.lowStockThreshold() != null ? r.lowStockThreshold() : cur != null ? cur.getLowStockThreshold() : null,
                r.service() != null ? r.service() : cur != null && cur.isService(),
                null, null, null);
    }

    private Long resolveCategory(Long businessId, String raw, Map<String, Long> cats) {
        String name = blankToNull(raw);
        if (name == null) return null;
        Long id = cats.get(name.toLowerCase(Locale.ROOT));
        if (id == null) {
            ProductCategory c = new ProductCategory();
            c.setBusinessId(businessId);
            c.setName(name);
            id = categories.save(c).getId();
            cats.put(name.toLowerCase(Locale.ROOT), id);
        }
        return id;
    }

    private Long checkedCategory(Long businessId, Long categoryId) {
        if (categoryId == null) return null;
        return categories.findByIdAndBusinessId(categoryId, businessId)
                .orElseThrow(() -> ApiException.notFound("Category")).getId();
    }

    /** Barcode / SKU lookup for scanners: exact barcode first, then SKU (case-insensitive). Active products only. */
    @GetMapping("/products/lookup")
    @Transactional(readOnly = true)
    public ProductView lookup(@PathVariable Long businessId, @org.springframework.web.bind.annotation.RequestParam String code) {
        access.require(businessId);
        String c = code == null ? "" : code.trim();
        if (c.isEmpty()) throw ApiException.badRequest("Code is required");
        List<Product> all = products.findByBusinessIdOrderByNameAsc(businessId);
        Product p = all.stream().filter(x -> x.isActive() && c.equals(x.getBarcode())).findFirst()
                .or(() -> all.stream().filter(x -> x.isActive() && x.getSku() != null && x.getSku().equalsIgnoreCase(c)).findFirst())
                .orElseThrow(() -> ApiException.notFound("No product with barcode or SKU '" + c + "'"));
        BigDecimal qty = stock.balance(businessId, p.getId());
        boolean low = !p.isService() && p.getLowStockThreshold().signum() > 0 && qty.compareTo(p.getLowStockThreshold()) <= 0;
        return new ProductView(access.canViewFinancials(businessId) ? p : withoutCost(p), qty, low);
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
        // StockService refuses negative balances; an override reason is honoured only for the OWNER.
        return stock.record(businessId, p.getId(), req.type(), req.quantity(), req.movementDate(),
                blankToNull(req.note()), "MANUAL", null, CurrentUser.id(), req.overrideReason());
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

@GetMapping("/products/page")
    @Transactional(readOnly = true)
    public PageResult<ProductView> page(
            @PathVariable Long businessId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size,
            @RequestParam(required = false) String q) {

        access.require(businessId);
        boolean fin = access.canViewFinancials(businessId);

        Page<Product> result = products.searchPage(
                businessId,
                PageQuery.search(q),
                PageQuery.of(page, size, "name:asc", "id:asc")
        );

        Map<Long, BigDecimal> balances = stock.balances(businessId);

        List<ProductView> content = result.getContent().stream().map(p -> {
            BigDecimal qty = balances.getOrDefault(p.getId(), BigDecimal.ZERO);
            boolean low = !p.isService()
                    && qty.compareTo(p.getLowStockThreshold()) <= 0
                    && p.getLowStockThreshold().signum() > 0;

            return new ProductView(
                    fin ? p : withoutCost(p),
                    qty,
                    low
            );
        }).toList();

        return new PageResult<>(
                content,
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages()
        );
    }

}
