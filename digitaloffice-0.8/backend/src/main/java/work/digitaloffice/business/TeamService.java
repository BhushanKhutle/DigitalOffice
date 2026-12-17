package work.digitaloffice.business;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.AuditService;
import work.digitaloffice.config.AppProperties;
import work.digitaloffice.security.CurrentUser;

/**
 * Business team: members, roles and email invitations.
 *
 * Roles:
 *  OWNER - everything, including roles and removing members.
 *  ADMIN - everything except changing roles or removing an owner.
 *  STAFF - day-to-day work (invoices, quotations, purchases, stock, attendance, cash book entries);
 *          cannot cancel documents, delete cash-book entries, see salaries, manage employees or the team,
 *          or edit the business profile.
 */
@Service
public class TeamService {

    private static final Set<String> ROLES = Set.of(BusinessUser.OWNER, BusinessUser.ADMIN, BusinessUser.STAFF);

    private final JdbcTemplate jdbc;
    private final BusinessAccessService access;
    private final BusinessUserRepository members;
    private final AuditService audit;
    private final AppProperties props;

    public TeamService(JdbcTemplate jdbc, BusinessAccessService access, BusinessUserRepository members, AuditService audit,
                       AppProperties props) {
        this.jdbc = jdbc;
        this.access = access;
        this.members = members;
        this.audit = audit;
        this.props = props;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> team(Long businessId) {
        access.require(businessId);
        List<Map<String, Object>> list = jdbc.queryForList("""
                SELECT bu.id, bu.user_id AS "userId", u.display_name AS "name", u.email, bu.role, bu.created_at AS "since",
                       (SELECT a.provider_subject FROM do_auth_identities a
                         WHERE a.user_id = u.id AND a.provider = 'PASSWORD' ORDER BY a.id LIMIT 1) AS "loginId",
                       (u.managed_by_business_id = bu.business_id) AS "managed",
                       (u.email_verified_at IS NOT NULL) AS "emailVerified"
                FROM do_business_users bu JOIN do_users u ON u.id = bu.user_id
                WHERE bu.business_id = ? ORDER BY CASE bu.role WHEN 'OWNER' THEN 0 WHEN 'ADMIN' THEN 1 ELSE 2 END, u.display_name
                """, businessId);
        List<Map<String, Object>> invites = jdbc.queryForList("""
                SELECT id, email, role, created_at AS "createdAt" FROM do_business_invites
                WHERE business_id = ? AND status = 'PENDING' ORDER BY created_at DESC
                """, businessId);
        return Map.of("members", list, "invites", invites);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> me(Long businessId) {
        BusinessUser m = access.require(businessId);
        Boolean staffFin = jdbc.queryForObject("SELECT staff_can_view_financials FROM do_businesses WHERE id = ?",
                Boolean.class, businessId);
        return Map.of("userId", m.getUserId(), "role", m.getRole(),
                "canViewFinancials", access.canViewFinancials(businessId),
                "staffCanViewFinancials", Boolean.TRUE.equals(staffFin));
    }

    /** Owner-only switch: allow STAFF to see financial reports, purchases, supplier balances and cost prices. */
    @Transactional
    public void setStaffFinancials(Long businessId, boolean allowed) {
        BusinessUser me = access.requireRole(businessId, BusinessUser.OWNER);
        jdbc.update("UPDATE do_businesses SET staff_can_view_financials = ?, updated_at = now() WHERE id = ?", allowed, businessId);
        audit.log(businessId, me.getUserId(), "BUSINESS", businessId, "STAFF_FINANCIALS", Map.of("allowed", allowed));
    }

    /** Adds an existing user immediately, otherwise stores a pending invite for that email. */
    @Transactional
    public Map<String, Object> invite(Long businessId, String rawEmail, String role) {
        BusinessUser me = access.requireRole(businessId, BusinessUser.OWNER, BusinessUser.ADMIN);
        String email = rawEmail.trim().toLowerCase(Locale.ROOT);
        checkRole(role);
        if (BusinessUser.OWNER.equals(role) && !BusinessUser.OWNER.equals(me.getRole())) {
            throw ApiException.forbidden("Only an owner can add another owner");
        }
        // Add straight away only users who have PROVED they own this email (verification link or Google sign-in),
        // or any user on a dev instance. Everyone else gets a pending invite that is accepted once they verify.
        List<Long> users = jdbc.queryForList("""
                SELECT DISTINCT u.id FROM do_users u
                WHERE lower(u.email) = ? AND (u.email_verified_at IS NOT NULL
                      OR (? AND EXISTS (SELECT 1 FROM do_auth_identities a WHERE a.user_id = u.id AND a.provider = 'DEV')))
                ORDER BY u.id
                """, Long.class, email, props.devLoginActive());
        if (!users.isEmpty()) {
            Long userId = users.get(0);
            if (members.findByBusinessIdAndUserId(businessId, userId).isPresent()) {
                throw ApiException.conflict(email + " is already a member");
            }
            BusinessUser m = new BusinessUser();
            m.setBusinessId(businessId);
            m.setUserId(userId);
            m.setRole(role);
            members.save(m);
            audit.log(businessId, me.getUserId(), "TEAM", userId, "ADD", Map.of("email", email, "role", role));
            return Map.of("status", "ADDED", "email", email);
        }
        Integer pending = jdbc.queryForObject("SELECT COUNT(*) FROM do_business_invites WHERE business_id = ? "
                + "AND lower(email) = ? AND status = 'PENDING'", Integer.class, businessId, email);
        if (pending != null && pending > 0) {
            jdbc.update("UPDATE do_business_invites SET role = ?, updated_at = now() WHERE business_id = ? "
                    + "AND lower(email) = ? AND status = 'PENDING'", role, businessId, email);
        } else {
            jdbc.update("INSERT INTO do_business_invites (business_id, email, role, invited_by) VALUES (?, ?, ?, ?)",
                    businessId, email, role, me.getUserId());
        }
        audit.log(businessId, me.getUserId(), "TEAM", null, "INVITE", Map.of("email", email, "role", role));
        return Map.of("status", "INVITED", "email", email);
    }

    @Transactional
    public void revokeInvite(Long businessId, Long inviteId) {
        BusinessUser me = access.requireRole(businessId, BusinessUser.OWNER, BusinessUser.ADMIN);
        int n = jdbc.update("UPDATE do_business_invites SET status = 'REVOKED', updated_at = now() "
                + "WHERE id = ? AND business_id = ? AND status = 'PENDING'", inviteId, businessId);
        if (n == 0) throw ApiException.notFound("Invite");
        audit.log(businessId, me.getUserId(), "TEAM", inviteId, "REVOKE_INVITE", null);
    }

    @Transactional
    public void changeRole(Long businessId, Long memberId, String role) {
        BusinessUser me = access.requireRole(businessId, BusinessUser.OWNER);
        checkRole(role);
        BusinessUser target = member(businessId, memberId);
        if (BusinessUser.OWNER.equals(target.getRole()) && !BusinessUser.OWNER.equals(role)) {
            requireAnotherOwner(businessId, target);
        }
        target.setRole(role);
        audit.log(businessId, me.getUserId(), "TEAM", target.getUserId(), "ROLE", Map.of("role", role));
    }

    @Transactional
    public void remove(Long businessId, Long memberId) {
        BusinessUser me = access.requireRole(businessId, BusinessUser.OWNER, BusinessUser.ADMIN);
        BusinessUser target = member(businessId, memberId);
        if (BusinessUser.OWNER.equals(target.getRole())) {
            if (!BusinessUser.OWNER.equals(me.getRole())) {
                throw ApiException.forbidden("Only an owner can remove an owner");
            }
            requireAnotherOwner(businessId, target);
        }
        members.delete(target);
        audit.log(businessId, me.getUserId(), "TEAM", target.getUserId(), "REMOVE", null);
    }


    @Transactional(readOnly = true)
    public Map<String, Object> permissionCatalog(Long businessId) {
        access.requireRole(businessId, BusinessUser.OWNER);
        return Map.of("permissions", BusinessAccessService.MODULE_PERMISSIONS.entrySet().stream()
                .map(e -> Map.of("code", e.getKey(), "label", e.getValue())).toList());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> memberPermissions(Long businessId, Long memberId) {
        access.requireRole(businessId, BusinessUser.OWNER);
        BusinessUser target = members.findById(memberId).filter(m -> m.getBusinessId().equals(businessId))
                .orElseThrow(() -> ApiException.notFound("Member"));
        List<String> permissions = jdbc.queryForList(
                "SELECT permission_code FROM do_business_user_permissions WHERE business_id=? AND user_id=? ORDER BY permission_code",
                String.class, businessId, target.getUserId());
        return Map.of("memberId", memberId, "userId", target.getUserId(), "role", target.getRole(), "permissions", permissions);
    }

    @Transactional
    public void setMemberPermissions(Long businessId, Long memberId, Set<String> permissions) {
        BusinessUser actor = access.requireRole(businessId, BusinessUser.OWNER);
        BusinessUser target = members.findById(memberId).filter(m -> m.getBusinessId().equals(businessId))
                .orElseThrow(() -> ApiException.notFound("Member"));
        if (!BusinessUser.STAFF.equals(target.getRole()))
            throw ApiException.badRequest("Permissions apply to STAFF members; OWNER and ADMIN retain full access");
        if (permissions == null || !BusinessAccessService.MODULE_PERMISSIONS.keySet().containsAll(permissions))
            throw ApiException.badRequest("Invalid permission code");
        jdbc.update("DELETE FROM do_business_user_permissions WHERE business_id=? AND user_id=?", businessId, target.getUserId());
        for (String code : permissions) {
            jdbc.update("INSERT INTO do_business_user_permissions(business_id,user_id,permission_code,granted_by) VALUES(?,?,?,?)",
                    businessId, target.getUserId(), code, actor.getUserId());
        }
        audit.log(businessId, actor.getUserId(), "TEAM", target.getUserId(), "MODULE_PERMISSIONS", Map.of("permissions", permissions));
    }

    @Transactional(readOnly = true)
    public Map<String, Object> counterCashiers(Long businessId, Long terminalId) {
        access.requireRole(businessId, BusinessUser.OWNER, BusinessUser.ADMIN);
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT cc.user_id AS \"userId\", u.display_name AS name, u.email, cc.active FROM do_pos_counter_cashiers cc JOIN do_users u ON u.id=cc.user_id WHERE cc.business_id=? AND cc.terminal_id=? ORDER BY u.display_name",
                businessId, terminalId);
        return Map.of("cashiers", rows);
    }

    @Transactional
    public void setCounterCashier(Long businessId, Long terminalId, Long userId, boolean active) {
        BusinessUser actor = access.requireRole(businessId, BusinessUser.OWNER, BusinessUser.ADMIN);
        // Match openShift's terminal-row lock so a shift cannot start concurrently with unassignment.
        if (jdbc.queryForList("SELECT id FROM do_pos_terminals WHERE id=? AND business_id=? FOR UPDATE", Long.class, terminalId, businessId).isEmpty())
            throw ApiException.notFound("POS terminal");
        BusinessUser target = members.findByBusinessIdAndUserId(businessId, userId)
                .orElseThrow(() -> ApiException.notFound("Business member"));
        if (!BusinessUser.STAFF.equals(target.getRole()))
            throw ApiException.badRequest("Only STAFF members can be assigned as cashiers");
        if (!active && !jdbc.queryForList("SELECT id FROM do_pos_shifts WHERE business_id=? AND terminal_id=? AND opened_by=? AND status='OPEN' LIMIT 1",
                Long.class, businessId, terminalId, userId).isEmpty())
            throw ApiException.conflict("Close this cashier's open shift before removing the counter assignment.");
        jdbc.update("INSERT INTO do_pos_counter_cashiers(business_id,terminal_id,user_id,active,assigned_by) VALUES(?,?,?,?,?) ON CONFLICT (business_id,terminal_id,user_id) DO UPDATE SET active=EXCLUDED.active, assigned_by=EXCLUDED.assigned_by, updated_at=now()",
                businessId, terminalId, userId, active, actor.getUserId());
        audit.log(businessId, actor.getUserId(), "POS_TERMINAL", terminalId, "CASHIER_ASSIGNMENT", Map.of("userId", userId, "active", active));
    }

    /**
     * Called when a user's email is proven: joins businesses the email was invited to.
     * Allowed only for GOOGLE (Google-verified email), VERIFIED (our verification link, or a password sign-in of a
     * user whose email is already verified) and DEV identities on a dev instance.
     */
    @Transactional
    public int acceptPendingInvites(Long userId, String rawEmail, String provider) {
        boolean allowed = "GOOGLE".equals(provider) || "VERIFIED".equals(provider)
                || ("DEV".equals(provider) && props.devLoginActive());
        if (!allowed || rawEmail == null || rawEmail.isBlank()) return 0;
        String email = rawEmail.trim().toLowerCase(Locale.ROOT);
        int added = jdbc.update("""
                INSERT INTO do_business_users (business_id, user_id, role)
                SELECT business_id, ?, role FROM do_business_invites WHERE lower(email) = ? AND status = 'PENDING'
                ON CONFLICT (business_id, user_id) DO NOTHING
                """, userId, email);
        jdbc.update("UPDATE do_business_invites SET status = 'ACCEPTED', updated_at = now() "
                + "WHERE lower(email) = ? AND status = 'PENDING'", email);
        return added;
    }

    private BusinessUser member(Long businessId, Long memberId) {
        BusinessUser m = members.findById(memberId).orElseThrow(() -> ApiException.notFound("Member"));
        if (!m.getBusinessId().equals(businessId)) throw ApiException.notFound("Member");
        if (m.getUserId().equals(CurrentUser.id())) {
            throw ApiException.badRequest("You cannot change or remove your own membership");
        }
        return m;
    }

    private void requireAnotherOwner(Long businessId, BusinessUser target) {
        Integer owners = jdbc.queryForObject("SELECT COUNT(*) FROM do_business_users WHERE business_id = ? AND role = 'OWNER' "
                + "AND id <> ?", Integer.class, businessId, target.getId());
        if (owners == null || owners == 0) {
            throw ApiException.badRequest("A business must keep at least one owner");
        }
    }

    private static void checkRole(String role) {
        if (!ROLES.contains(role)) throw ApiException.badRequest("Role must be OWNER, ADMIN or STAFF");
    }
}
