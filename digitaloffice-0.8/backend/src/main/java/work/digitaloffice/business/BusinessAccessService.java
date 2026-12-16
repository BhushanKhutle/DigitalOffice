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


    public static final java.util.Map<String, String> MODULE_PERMISSIONS = java.util.Map.ofEntries(
            java.util.Map.entry("DASHBOARD", "Dashboard"),
            java.util.Map.entry("CUSTOMERS", "Customers"),
            java.util.Map.entry("SUPPLIERS", "Suppliers"),
            java.util.Map.entry("PRODUCTS", "Products & Stock"),
            java.util.Map.entry("INVOICES", "Invoices"),
            java.util.Map.entry("QUOTATIONS", "Quotations"),
            java.util.Map.entry("PURCHASES", "Purchases"),
            java.util.Map.entry("POS", "POS Billing"),
            java.util.Map.entry("POS_REPORTS", "POS Reports"),
            java.util.Map.entry("BUSINESS_REPORTS", "Business Reports"),
            java.util.Map.entry("TEAM", "Team"),
            java.util.Map.entry("SETTINGS", "Settings")
    );

    public boolean hasPermission(Long businessId, String code) {
        BusinessUser member = require(businessId);
        if (!BusinessUser.STAFF.equals(member.getRole())) return true;
        if (!MODULE_PERMISSIONS.containsKey(code)) return false;
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM do_business_user_permissions WHERE business_id=? AND user_id=? AND permission_code=?",
                Integer.class, businessId, member.getUserId(), code);
        return n != null && n > 0;
    }

    public void requirePermission(Long businessId, String code) {
        if (!hasPermission(businessId, code)) {
            throw ApiException.forbidden("You do not have permission to access " +
                    MODULE_PERMISSIONS.getOrDefault(code, "this feature"));
        }
    }

    public BusinessUser requirePermissionAndReturnMember(Long businessId, String code) {
        BusinessUser member = require(businessId);
        requirePermission(businessId, code);
        return member;
    }

    public void requireAssignedCounter(Long businessId, Long terminalId) {
        BusinessUser member = requirePermissionAndReturnMember(businessId, "POS");
        if (!BusinessUser.STAFF.equals(member.getRole())) return;
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM do_pos_counter_cashiers WHERE business_id=? AND terminal_id=? AND user_id=? AND active=TRUE",
                Integer.class, businessId, terminalId, member.getUserId());
        if (n == null || n == 0) throw ApiException.forbidden("You are not assigned to this POS counter");
    }

    public void requireShiftAccess(Long businessId, Long shiftId) {
        BusinessUser member = requirePermissionAndReturnMember(businessId, "POS");
        if (!BusinessUser.STAFF.equals(member.getRole())) return;
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM do_pos_shifts s JOIN do_pos_counter_cashiers cc ON cc.business_id=s.business_id AND cc.terminal_id=s.terminal_id AND cc.user_id=? AND cc.active=TRUE WHERE s.business_id=? AND s.id=?",
                Integer.class, member.getUserId(), businessId, shiftId);
        if (n == null || n == 0) throw ApiException.forbidden("You are not assigned to this POS counter");
    }

    public BusinessUser requireRole(Long businessId, String... roles) {
        BusinessUser m = require(businessId);
        if (Arrays.stream(roles).noneMatch(r -> r.equals(m.getRole()))) {
            throw ApiException.forbidden("Your role does not allow this action");
        }
        return m;
    }
}
