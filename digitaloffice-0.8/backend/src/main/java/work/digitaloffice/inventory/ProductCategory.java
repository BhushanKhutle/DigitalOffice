package work.digitaloffice.inventory;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import work.digitaloffice.common.BaseEntity;

@Entity
@Table(name = "do_product_categories")
@Getter
@Setter
public class ProductCategory extends BaseEntity {

    private Long businessId;
    private String name;
}
