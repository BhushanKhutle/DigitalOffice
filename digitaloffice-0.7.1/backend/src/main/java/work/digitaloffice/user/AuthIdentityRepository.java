package work.digitaloffice.user;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AuthIdentityRepository extends JpaRepository<AuthIdentity, Long> {

    Optional<AuthIdentity> findByProviderAndProviderSubject(String provider, String providerSubject);

    List<AuthIdentity> findByUserId(Long userId);

    Optional<AuthIdentity> findFirstByUserIdAndProviderOrderByIdAsc(Long userId, String provider);
}
