package work.digitaloffice.auth;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.business.TeamService;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.config.AppProperties;
import work.digitaloffice.security.CurrentUser;
import work.digitaloffice.user.User;
import work.digitaloffice.user.UserDto;
import work.digitaloffice.user.UserService;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    public record GoogleLoginRequest(@NotBlank String credential) {}

    public record DevLoginRequest(@NotBlank @Email String email, @Size(max = 200) String name) {}

    public record LoginRequest(@NotBlank @Size(max = 320) String loginId, @NotBlank @Size(max = 200) String password) {}

    public record RegisterRequest(@NotBlank @Email @Size(max = 320) String email,
                                  @NotBlank @Size(max = 200) String password,
                                  @Size(max = 200) String name) {}

    public record TokenRequest(@NotBlank @Size(max = 200) String token) {}

    public record EmailRequest(@NotBlank @Size(max = 320) String email) {}

    public record ResetPasswordRequest(@NotBlank @Size(max = 200) String token, @NotBlank @Size(max = 200) String password) {}

    public record ChangePasswordRequest(@Size(max = 200) String currentPassword, @NotBlank @Size(max = 200) String newPassword) {}

    public record SetPasswordRequest(@NotBlank @Size(max = 200) String newPassword) {}

    public record AuthResponse(String token, UserDto user) {}

    public record AuthConfig(String googleClientId, boolean googleEnabled, boolean devLoginEnabled,
                             boolean passwordLogin, boolean registrationEnabled, boolean emailSending) {}

    private final GoogleTokenVerifierService google;
    private final UserService users;
    private final AppProperties props;
    private final TeamService team;
    private final AccountService accounts;
    private final MailService mail;

    public AuthController(GoogleTokenVerifierService google, UserService users, AppProperties props,
                          TeamService team, AccountService accounts, MailService mail) {
        this.google = google;
        this.users = users;
        this.props = props;
        this.team = team;
        this.accounts = accounts;
        this.mail = mail;
    }

    /** Public: tells the frontend which sign-in options are available. */
    @GetMapping("/config")
    public AuthConfig config() {
        return new AuthConfig(props.google().clientId(), google.isConfigured(), props.devLoginActive(),
                true, true, mail.enabled());
    }

    // ---------------- password sign-in / sign-up

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest req) {
        return response(accounts.login(req.loginId(), req.password()));
    }

    @PostMapping("/register")
    public AuthResponse register(@Valid @RequestBody RegisterRequest req) {
        return response(accounts.register(req.email(), req.password(), req.name()));
    }

    @PostMapping("/verify-email")
    public Map<String, Object> verifyEmail(@Valid @RequestBody TokenRequest req) {
        return accounts.verifyEmail(req.token());
    }

    /** Signed-in user: send the verification email again (max 3 per hour). */
    @PostMapping("/resend-verification")
    public Map<String, Object> resendVerification() {
        return accounts.resendVerification(CurrentUser.id());
    }

    /** Always 204, whether or not the email has an account. */
    @PostMapping("/forgot-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void forgotPassword(@Valid @RequestBody EmailRequest req) {
        accounts.forgotPassword(req.email());
    }

    @PostMapping("/reset-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetPassword(@Valid @RequestBody ResetPasswordRequest req) {
        accounts.resetPassword(req.token(), req.password());
    }

    /** Returns a new token: all other sessions end. */
    @PostMapping("/change-password")
    public AuthResponse changePassword(@Valid @RequestBody ChangePasswordRequest req) {
        return response(accounts.changePassword(CurrentUser.id(), req.currentPassword(), req.newPassword()));
    }

    /** Add password sign-in to an account that has none (e.g. Google-only). */
    @PostMapping("/set-password")
    public AuthResponse setPassword(@Valid @RequestBody SetPasswordRequest req) {
        return response(accounts.setInitialPassword(CurrentUser.id(), req.newPassword()));
    }

    @GetMapping("/account")
    public Map<String, Object> account() {
        return accounts.account(CurrentUser.id());
    }

    // ---------------- Google

    @PostMapping("/google")
    public AuthResponse google(@Valid @RequestBody GoogleLoginRequest req) {
        GoogleIdToken.Payload p = verifiedGoogle(req.credential());
        return response(accounts.googleLogin(p.getSubject(), p.getEmail(), (String) p.get("name"), (String) p.get("picture")));
    }

    /** Signed-in user: link Google (proves the email, adds "Continue with Google"). */
    @PostMapping("/link-google")
    public UserDto linkGoogle(@Valid @RequestBody GoogleLoginRequest req) {
        GoogleIdToken.Payload p = verifiedGoogle(req.credential());
        accounts.linkGoogle(CurrentUser.id(), p.getSubject(), p.getEmail());
        return users.dto(CurrentUser.id());
    }

    private GoogleIdToken.Payload verifiedGoogle(String credential) {
        GoogleIdToken.Payload p = google.verify(credential);
        if (!Boolean.TRUE.equals(p.getEmailVerified())) {
            throw ApiException.forbidden("Google account email is not verified");
        }
        return p;
    }

    // ---------------- development only

    /**
     * Local development only: requires APP_ENV=dev AND DEV_LOGIN_ENABLED=true (production refuses to start with it).
     * Pending invites are accepted here only because a dev instance has no real users.
     */
    @PostMapping("/dev-login")
    public AuthResponse devLogin(@Valid @RequestBody DevLoginRequest req) {
        if (!props.devLoginActive()) {
            throw ApiException.notFound("Endpoint");
        }
        String email = req.email().trim().toLowerCase(Locale.ROOT);
        User user = users.loginWithIdentity("DEV", email, email, req.name(), null);
        team.acceptPendingInvites(user.getId(), email, "DEV");
        return response(accounts.session(user, false));
    }

    /** DEV only (no SMTP on the dev server): emails that would have been sent, newest first. */
    @GetMapping("/dev/outbox")
    public List<Map<String, String>> devOutbox(@RequestParam(required = false) String to) {
        if (!props.devLoginActive()) {
            throw ApiException.notFound("Endpoint");
        }
        return mail.devOutbox(to);
    }

    @GetMapping("/me")
    public UserDto me() {
        return users.dto(CurrentUser.id());
    }

    private static AuthResponse response(AccountService.Session s) {
        return new AuthResponse(s.token(), s.user());
    }
}
