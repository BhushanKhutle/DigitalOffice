package work.digitaloffice.business;

import java.util.Arrays;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.security.CurrentUser;

/**
 * Business-level data isolation and role checks. Every business-scoped endpoint must call one of these first.
 * Non-members get 404 (not 403) so business ids cannot be probed.
 *
 * Permission levels:
 *  require          - any member (OWNER, ADMIN, STAFF)
 *  requireFinancials- OWNER/ADMIN, or STAFF when the owner enabled "staff can view financials"
 *                     (reports, profit, purchases, supplier balances, cost prices)
 *  requireManager   - OWNER/ADMIN (cancel, delete, salary, employees, team, settings)
 *  requireRole(OWNER) - owner-only actions (roles, stock override, financial permission)
 */
@Service
public class BusinessAccessService {

    private final BusinessUserRepository members;
    private final JdbcTemplate jdbc;

    public BusinessAccessService(BusinessUserRepository members, JdbcTemplate jdbc) {
        this.members = members;
        this.jdbc = jdbc;
    }

    public BusinessUser require(Long businessId) {
        return members.findByBusinessIdAndUserId(businessId, CurrentUser.id())
                .orElseThrow(() -> ApiException.notFound("Business"));
    }

    /** OWNER or ADMIN: cancellations, deletions, salary, employees, team. */
    public BusinessUser requireManager(Long businessId) {
        return requireRole(businessId, BusinessUser.OWNER, BusinessUser.ADMIN);
    }

    /** Financial data: managers always; staff only when the owner allowed it. */
    public BusinessUser requireFinancials(Long businessId) {
        BusinessUser m = require(businessId);
        if (!canViewFinancials(m)) {
            throw ApiException.forbidden("Financial reports are available to the owner and admins");
        }
        return m;
    }

    /** Same rule as requireFinancials, without throwing (used to hide fields such as purchase price). */
    public boolean canViewFinancials(Long businessId) {
        return canViewFinancials(require(businessId));
    }

    private boolean canViewFinancials(BusinessUser m) {
        if (!BusinessUser.STAFF.equals(m.getRole())) return true;
        Boolean allowed = jdbc.queryForObject("SELECT staff_can_view_financials FROM do_businesses WHERE id = ?",
                Boolean.class, m.getBusinessId());
        return Boolean.TRUE.equals(allowed);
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
