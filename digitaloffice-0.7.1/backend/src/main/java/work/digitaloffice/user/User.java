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
    /** Session tokens carry this number; increasing it ends every existing session (V9). */
    private int tokenVersion;
    /** Set when the user proved they own `email` (link from our email, Google sign-in). NULL = not verified. */
    private OffsetDateTime emailVerifiedAt;
    /** Set for accounts an owner/admin created with a temporary password; only that business may reset it. */
    private Long managedByBusinessId;
}
