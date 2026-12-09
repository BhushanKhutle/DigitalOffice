package work.digitaloffice.user;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import work.digitaloffice.common.BaseEntity;

/** A login identity (Google sub, etc.) linked to a DigitalOffice user. */
@Entity
@Table(name = "do_auth_identities")
@Getter
@Setter
public class AuthIdentity extends BaseEntity {

    private Long userId;
    private String provider;
    private String providerSubject;
    private String email;
}
