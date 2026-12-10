package work.digitaloffice.purchase;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import work.digitaloffice.common.BaseEntity;

@Entity
@Table(name = "do_suppliers")
@Getter
@Setter
public class Supplier extends BaseEntity {

    private Long businessId;
    private String name;
    private String gstin;
    private String phone;
    private String email;
    private String address;
    private String stateCode;
}
