package work.digitaloffice.customer;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import work.digitaloffice.common.BaseEntity;

@Entity
@Table(name = "do_customers")
@Getter
@Setter
public class Customer extends BaseEntity {

    private Long businessId;
    private String name;
    private String gstin;
    private String phone;
    private String email;
    private String billingAddress;
    private String stateCode;
}
