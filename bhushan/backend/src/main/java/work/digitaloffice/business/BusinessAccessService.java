package work.digitaloffice.business;

import java.util.Arrays;
import org.springframework.stereotype.Service;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.security.CurrentUser;

/**
 * Business-level data isolation. Every business-scoped endpoint must call require(...) first.
 * Non-members get 404 (not 403) so business ids cannot be probed.
 */
@Service
public class BusinessAccessService {

    private final BusinessUserRepository members;

    public BusinessAccessService(BusinessUserRepository members) {
        this.members = members;
    }

    public BusinessUser require(Long businessId) {
        return members.findByBusinessIdAndUserId(businessId, CurrentUser.id())
                .orElseThrow(() -> ApiException.notFound("Business"));
    }

    /** OWNER or ADMIN: cancellations, deletions, salary, employees, team. */
    public BusinessUser requireManager(Long businessId) {
        return requireRole(businessId, BusinessUser.OWNER, BusinessUser.ADMIN);
    }

    public boolean isStaff(Long businessId) {
        return BusinessUser.STAFF.equals(require(businessId).getRole());
    }

    public BusinessUser requireRole(Long businessId, String... roles) {
        BusinessUser m = require(businessId);
        if (Arrays.stream(roles).noneMatch(r -> r.equals(m.getRole()))) {
            throw ApiException.forbidden("Your role does not allow this action");
        }
        return m;
    }
}
