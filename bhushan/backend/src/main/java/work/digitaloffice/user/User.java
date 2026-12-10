package work.digitaloffice.user;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import lombok.Getter;
import lombok.Setter;
import work.digitaloffice.common.BaseEntity;

@Entity
@Table(name = "do_users")
@Getter
@Setter
public class User extends BaseEntity {

    private String email;
    private String displayName;
    private String avatarUrl;
    private String status = "ACTIVE";
    private OffsetDateTime lastLoginAt;
}
