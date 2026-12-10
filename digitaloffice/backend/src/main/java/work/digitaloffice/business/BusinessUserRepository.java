package work.digitaloffice.business;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BusinessUserRepository extends JpaRepository<BusinessUser, Long> {

    List<BusinessUser> findByUserId(Long userId);

    Optional<BusinessUser> findByBusinessIdAndUserId(Long businessId, Long userId);
}
