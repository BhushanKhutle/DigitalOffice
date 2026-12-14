package work.digitaloffice.inventory;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import lombok.Getter;
import lombok.Setter;
import work.digitaloffice.common.BaseEntity;

@Entity
@Table(name = "do_products")
@Getter
@Setter
public class Product extends BaseEntity {

    private Long businessId;
    private Long categoryId;
    private String name;
    private String sku;
    private String barcode;
    private String hsnSac;
    private String unit = "NOS";
    private BigDecimal salePrice = BigDecimal.ZERO;
    private BigDecimal purchasePrice = BigDecimal.ZERO;
    private BigDecimal taxRate = BigDecimal.valueOf(18);
    private BigDecimal lowStockThreshold = BigDecimal.ZERO;

    @Column(name = "is_service")
    private boolean service;

    private boolean active = true;
}
