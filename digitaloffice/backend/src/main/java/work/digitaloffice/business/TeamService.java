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

    public TeamService(JdbcTemplate jdbc, BusinessAccessService access, BusinessUserRepository members, AuditService audit) {
        this.jdbc = jdbc;
        this.access = access;
        this.members = members;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> team(Long businessId) {
        access.require(businessId);
        List<Map<String, Object>> list = jdbc.queryForList("""
                SELECT bu.id, bu.user_id AS "userId", u.display_name AS "name", u.email, bu.role, bu.created_at AS "since"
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
        return Map.of("userId", m.getUserId(), "role", m.getRole());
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
        List<Long> users = jdbc.queryForList("SELECT id FROM do_users WHERE lower(email) = ? ORDER BY id", Long.class, email);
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

    /** Called after every successful sign-in: joins businesses the email was invited to. */
    @Transactional
    public int acceptPendingInvites(Long userId, String rawEmail) {
        if (rawEmail == null || rawEmail.isBlank()) return 0;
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
