package work.digitaloffice.auth;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Locale;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.business.TeamService;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.config.AppProperties;
import work.digitaloffice.security.CurrentUser;
import work.digitaloffice.security.JwtService;
import work.digitaloffice.user.User;
import work.digitaloffice.user.UserDto;
import work.digitaloffice.user.UserService;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    public record GoogleLoginRequest(@NotBlank String credential) {}

    public record DevLoginRequest(@NotBlank @Email String email, @Size(max = 200) String name) {}

    public record AuthResponse(String token, UserDto user) {}

    public record AuthConfig(String googleClientId, boolean googleEnabled, boolean devLoginEnabled) {}

    private final GoogleTokenVerifierService google;
    private final UserService users;
    private final JwtService jwt;
    private final AppProperties props;
    private final TeamService team;

    public AuthController(GoogleTokenVerifierService google, UserService users, JwtService jwt, AppProperties props,
                          TeamService team) {
        this.google = google;
        this.users = users;
        this.jwt = jwt;
        this.props = props;
        this.team = team;
    }

    /** Public: tells the frontend which sign-in options are available. */
    @GetMapping("/config")
    public AuthConfig config() {
        return new AuthConfig(props.google().clientId(), google.isConfigured(), props.auth().devLoginEnabled());
    }

    @PostMapping("/google")
    public AuthResponse google(@Valid @RequestBody GoogleLoginRequest req) {
        GoogleIdToken.Payload p = google.verify(req.credential());
        if (!Boolean.TRUE.equals(p.getEmailVerified())) {
            throw ApiException.forbidden("Google account email is not verified");
        }
        User user = users.loginWithIdentity("GOOGLE", p.getSubject(), p.getEmail(),
                (String) p.get("name"), (String) p.get("picture"));
        team.acceptPendingInvites(user.getId(), p.getEmail()); // Google email is verified above
        return new AuthResponse(jwt.issue(user.getId()), UserDto.from(user));
    }

    /** Local development only. Disabled when DEV_LOGIN_ENABLED=false. */
    @PostMapping("/dev-login")
    public AuthResponse devLogin(@Valid @RequestBody DevLoginRequest req) {
        if (!props.auth().devLoginEnabled()) {
            throw ApiException.notFound("Endpoint");
        }
        String email = req.email().trim().toLowerCase(Locale.ROOT);
        User user = users.loginWithIdentity("DEV", email, email, req.name(), null);
        team.acceptPendingInvites(user.getId(), email);
        return new AuthResponse(jwt.issue(user.getId()), UserDto.from(user));
    }

    @GetMapping("/me")
    public UserDto me() {
        return UserDto.from(users.get(CurrentUser.id()));
    }
}
