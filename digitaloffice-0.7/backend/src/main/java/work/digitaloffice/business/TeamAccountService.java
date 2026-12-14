package work.digitaloffice.business;

import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import work.digitaloffice.auth.AccountService;
import work.digitaloffice.auth.Secrets;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.AuditService;
import work.digitaloffice.user.AuthIdentity;
import work.digitaloffice.user.AuthIdentityRepository;
import work.digitaloffice.user.User;
import work.digitaloffice.user.UserRepository;

/**
 * Owner/admin creates staff accounts with a user ID + temporary password (no email needed), and resets the
 * password of accounts their business created. Separate from TeamService to avoid a circular dependency
 * (AccountService -> TeamService for invites).
 */
@Service
public class TeamAccountService {

    private final BusinessAccessService access;
    private final BusinessUserRepository members;
    private final AccountService accounts;
    private final AuthIdentityRepository identities;
    private final UserRepository users;
    private final AuditService audit;

    public TeamAccountService(BusinessAccessService access, BusinessUserRepository members, AccountService accounts,
                              AuthIdentityRepository identities, UserRepository users, AuditService audit) {
        this.access = access;
        this.members = members;
        this.accounts = accounts;
        this.identities = identities;
        this.users = users;
        this.audit = audit;
    }

    /** Returns the temporary password ONCE (it is not stored anywhere except as a hash). */
    @Transactional
    public Map<String, Object> createMember(Long businessId, String loginId, String name, String role) {
        BusinessUser me = access.requireRole(businessId, BusinessUser.OWNER, BusinessUser.ADMIN);
        if (BusinessUser.OWNER.equals(role) && !BusinessUser.OWNER.equals(me.getRole())) {
            throw ApiException.forbidden("Only an owner can add another owner");
        }
        if (!BusinessUser.ADMIN.equals(role) && !BusinessUser.STAFF.equals(role) && !BusinessUser.OWNER.equals(role)) {
            throw ApiException.badRequest("Role must be OWNER, ADMIN or STAFF");
        }
        String temp = Secrets.tempPassword();
        User u = accounts.createManagedUser(loginId, name, temp, businessId);
        BusinessUser m = new BusinessUser();
        m.setBusinessId(businessId);
        m.setUserId(u.getId());
        m.setRole(role);
        members.save(m);
        String id = AccountService.normalize(loginId);
        audit.log(businessId, me.getUserId(), "TEAM", u.getId(), "CREATE_ACCOUNT", Map.of("loginId", id, "role", role));
        return Map.of("loginId", id, "temporaryPassword", temp, "role", role);
    }

    /** New temporary password for a member whose account this business created. Ends their sessions. */
    @Transactional
    public Map<String, Object> resetMemberPassword(Long businessId, Long memberId) {
        BusinessUser me = access.requireRole(businessId, BusinessUser.OWNER, BusinessUser.ADMIN);
        BusinessUser target = members.findById(memberId).filter(m -> m.getBusinessId().equals(businessId))
                .orElseThrow(() -> ApiException.notFound("Member"));
        if (target.getUserId().equals(me.getUserId())) throw ApiException.badRequest("Use My account to change your own password");
        if (BusinessUser.OWNER.equals(target.getRole()) && !BusinessUser.OWNER.equals(me.getRole())) {
            throw ApiException.forbidden("Only an owner can reset an owner's password");
        }
        User u = users.findById(target.getUserId()).orElseThrow(() -> ApiException.notFound("Member"));
        if (!businessId.equals(u.getManagedByBusinessId())) {
            throw ApiException.forbidden("This person manages their own account. They can use 'Forgot password' on the sign-in page.");
        }
        AuthIdentity id = identities.findFirstByUserIdAndProviderOrderByIdAsc(u.getId(), AccountService.PASSWORD)
                .orElseThrow(() -> ApiException.badRequest("This member has no password sign-in"));
        String temp = Secrets.tempPassword();
        accounts.setPassword(id, temp, true);
        audit.log(businessId, me.getUserId(), "TEAM", u.getId(), "RESET_PASSWORD", Map.of("loginId", id.getProviderSubject()));
        return Map.of("loginId", id.getProviderSubject(), "temporaryPassword", temp);
    }
}
