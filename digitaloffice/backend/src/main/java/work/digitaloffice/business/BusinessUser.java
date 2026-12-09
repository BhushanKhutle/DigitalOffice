package work.digitaloffice.business;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import work.digitaloffice.common.BaseEntity;

@Entity
@Table(name = "do_business_users")
@Getter
@Setter
public class BusinessUser extends BaseEntity {

    public static final String OWNER = "OWNER";
    public static final String ADMIN = "ADMIN";
    public static final String STAFF = "STAFF";

    private Long businessId;
    private Long userId;
    private String role = OWNER;
}
