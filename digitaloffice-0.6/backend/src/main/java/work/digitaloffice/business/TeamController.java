package work.digitaloffice.business;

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

    private final TeamService team;

    public TeamController(TeamService team) {
        this.team = team;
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
