package work.digitaloffice.business;

import jakarta.validation.constraints.NotNull;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/businesses/{businessId}/members")
public class TeamController {

    public record InviteRequest(@NotBlank @Email @Size(max = 320) String email,
                                @NotBlank @Pattern(regexp = "OWNER|ADMIN|STAFF") String role) {}

    public record RoleRequest(@NotBlank @Pattern(regexp = "OWNER|ADMIN|STAFF") String role) {}

    public record CreateAccountRequest(
            @NotBlank @Size(min = 3, max = 100) @Pattern(regexp = "^[A-Za-z0-9][A-Za-z0-9._@+-]{2,99}$",
                    message = "letters, digits and . _ - @ only") String loginId,
            @Size(max = 200) String name,
            @NotBlank @Pattern(regexp = "OWNER|ADMIN|STAFF") String role) {}

    private final TeamService team;
    private final TeamAccountService accounts;

    public TeamController(TeamService team, TeamAccountService accounts) {
        this.team = team;
        this.accounts = accounts;
    }

    /** Owner/admin creates a sign-in for a team member: user ID + temporary password (shown once). */
    @PostMapping("/accounts")
    public Map<String, Object> createAccount(@PathVariable Long businessId, @Valid @RequestBody CreateAccountRequest req) {
        return accounts.createMember(businessId, req.loginId(), req.name(), req.role());
    }

    /** New temporary password for a member whose account this business created. */
    @PostMapping("/{memberId}/reset-password")
    public Map<String, Object> resetPassword(@PathVariable Long businessId, @PathVariable Long memberId) {
        return accounts.resetMemberPassword(businessId, memberId);
    }

    @GetMapping
    public Map<String, Object> list(@PathVariable Long businessId) {
        return team.team(businessId);
    }

    @GetMapping("/me")
    public Map<String, Object> me(@PathVariable Long businessId) {
        return team.me(businessId);
    }

    public record StaffFinancialsRequest(boolean allowed) {}


    public record PermissionsRequest(@jakarta.validation.constraints.NotNull java.util.Set<
            @NotBlank @Pattern(regexp = "DASHBOARD|CUSTOMERS|SUPPLIERS|PRODUCTS|INVOICES|QUOTATIONS|PURCHASES|POS|POS_REPORTS|BUSINESS_REPORTS|TEAM|SETTINGS")
            String> permissions) {}
    public record CounterCashierRequest(@NotNull Long userId, boolean active) {}

    @GetMapping("/permissions/catalog")
    public Map<String, Object> permissionCatalog(@PathVariable Long businessId) {
        return team.permissionCatalog(businessId);
    }

    @GetMapping("/{memberId}/permissions")
    public Map<String, Object> memberPermissions(@PathVariable Long businessId, @PathVariable Long memberId) {
        return team.memberPermissions(businessId, memberId);
    }

    @PutMapping("/{memberId}/permissions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void setMemberPermissions(@PathVariable Long businessId, @PathVariable Long memberId,
                                     @Valid @RequestBody PermissionsRequest req) {
        team.setMemberPermissions(businessId, memberId, req.permissions());
    }

    @GetMapping("/pos/counter-cashiers")
    public Map<String, Object> counterCashiers(@PathVariable Long businessId,
            @org.springframework.web.bind.annotation.RequestParam Long terminalId) {
        return team.counterCashiers(businessId, terminalId);
    }

    @PutMapping("/pos/counter-cashiers")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void setCounterCashier(@PathVariable Long businessId,
            @org.springframework.web.bind.annotation.RequestParam Long terminalId,
            @Valid @RequestBody CounterCashierRequest req) {
        team.setCounterCashier(businessId, terminalId, req.userId(), req.active());
    }

    /** Owner only. */
    @PutMapping("/staff-financials")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void staffFinancials(@PathVariable Long businessId, @RequestBody StaffFinancialsRequest req) {
        team.setStaffFinancials(businessId, req.allowed());
    }

    @PostMapping("/invite")
    public Map<String, Object> invite(@PathVariable Long businessId, @Valid @RequestBody InviteRequest req) {
        return team.invite(businessId, req.email(), req.role());
    }

    @DeleteMapping("/invites/{inviteId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(@PathVariable Long businessId, @PathVariable Long inviteId) {
        team.revokeInvite(businessId, inviteId);
    }

    @PutMapping("/{memberId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void role(@PathVariable Long businessId, @PathVariable Long memberId, @Valid @RequestBody RoleRequest req) {
        team.changeRole(businessId, memberId, req.role());
    }

    @DeleteMapping("/{memberId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@PathVariable Long businessId, @PathVariable Long memberId) {
        team.remove(businessId, memberId);
    }
}
