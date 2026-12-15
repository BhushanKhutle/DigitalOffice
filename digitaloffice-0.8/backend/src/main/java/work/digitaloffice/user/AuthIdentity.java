package work.digitaloffice.user;

import java.time.OffsetDateTime;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import work.digitaloffice.common.BaseEntity;

/**
 * A login method linked to a DigitalOffice user: GOOGLE (subject = Google "sub"), PASSWORD (subject = lower-case
 * user ID) or DEV (development only). The password columns are used only by PASSWORD identities.
 */
@Entity
@Table(name = "do_auth_identities")
@Getter
@Setter
public class AuthIdentity extends BaseEntity {

    private Long userId;
    private String provider;
    private String providerSubject;
    private String email;

    /** BCrypt hash. Never the password itself. NULL = password sign-in disabled. */
    private String passwordHash;
    private int failedAttempts;
    private OffsetDateTime lockedUntil;
    /** Temporary password set by an owner/admin or the reset script: must be changed at the next sign-in. */
    private boolean mustChangePassword;
    private OffsetDateTime passwordChangedAt;
}
