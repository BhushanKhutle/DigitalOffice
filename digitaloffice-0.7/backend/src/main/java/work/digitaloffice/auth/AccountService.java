package work.digitaloffice.auth;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import work.digitaloffice.business.TeamService;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.AuditService;
import work.digitaloffice.security.JwtService;
import work.digitaloffice.user.AuthIdentity;
import work.digitaloffice.user.AuthIdentityRepository;
import work.digitaloffice.user.User;
import work.digitaloffice.user.UserRepository;
import work.digitaloffice.user.UserService;

/**
 * User ID + password accounts, email verification, password reset, and linking Google to an account.
 *
 * Security rules (see docs/AUTH_PASSWORD_LOGIN.md):
 *  - Passwords are stored only as BCrypt hashes.
 *  - Sign-in errors never reveal whether a user ID exists ("Invalid user ID or password"), and unknown IDs
 *    still run a BCrypt check so the response time is the same.
 *  - 5 wrong passwords lock the sign-in for 15 minutes.
 *  - A password change / reset increases the user's token version, which ends all older sessions.
 *  - Pending team invites are accepted only for a VERIFIED email (verification link or Google).
 *  - Pre-hijack protection: if someone signs in with Google for an email that an UNVERIFIED password account
 *    already uses, the Google user takes over that account and the unverified password is disabled.
 */
@Service
public class AccountService {

    public static final String PASSWORD = "PASSWORD";
    static final int MAX_FAILED = 5;
    static final Duration LOCK = Duration.ofMinutes(15);
    static final Duration VERIFY_TTL = Duration.ofHours(24);
    static final Duration RESET_TTL = Duration.ofHours(1);
    static final int MAX_LINKS_PER_HOUR = 3;

    /** user ID: email, or (for accounts created by an owner) a username of letters, digits, . _ - */
    static final Pattern LOGIN_ID = Pattern.compile("^[a-z0-9][a-z0-9._@+-]{2,99}$");
    static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private static final String INVALID_LOGIN = "Invalid user ID or password";

    private final UserRepository users;
    private final AuthIdentityRepository identities;
    private final UserService userService;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final EmailTokenService tokens;
    private final MailService mail;
    private final TeamService team;
    private final AuditService audit;
    /** Hash of a random string: compared against for unknown user IDs so timing does not reveal them. */
    private final String dummyHash;

    public AccountService(UserRepository users, AuthIdentityRepository identities, UserService userService,
                          PasswordEncoder encoder, JwtService jwt, EmailTokenService tokens, MailService mail,
                          TeamService team, AuditService audit) {
        this.users = users;
        this.identities = identities;
        this.userService = userService;
        this.encoder = encoder;
        this.jwt = jwt;
        this.tokens = tokens;
        this.mail = mail;
        this.team = team;
        this.audit = audit;
        this.dummyHash = encoder.encode(Secrets.urlToken());
    }

    public record Session(String token, work.digitaloffice.user.UserDto user) {}

    public static String normalize(String loginId) {
        return loginId == null ? "" : loginId.trim().toLowerCase(Locale.ROOT);
    }

    // ------------------------------------------------------------------ register / sign in

    /** Self sign-up: the user ID is the email. The account works immediately; the email is verified separately. */
    @Transactional
    public Session register(String rawEmail, String password, String name) {
        String email = normalize(rawEmail);
        if (!EMAIL.matcher(email).matches() || email.length() > 320) throw ApiException.badRequest("Enter a valid email address");
        PasswordPolicy.check(password, email);
        if (identities.findByProviderAndProviderSubject(PASSWORD, email).isPresent()) {
            throw ApiException.conflict("An account with this email already exists. Sign in, or use 'Forgot password'.");
        }
        // Someone already signs in with Google using this address: they own it, so no second account.
        // (Generic message: says no more than "an account exists".)
        boolean googleOwned = users.findFirstByEmailIgnoreCaseOrderByIdAsc(email)
                .map(u -> identities.findFirstByUserIdAndProviderOrderByIdAsc(u.getId(), "GOOGLE").isPresent()).orElse(false);
        if (googleOwned) {
            throw ApiException.conflict("An account with this email already exists. Sign in with Google, then set a password in My account.");
        }

        User u = new User();
        u.setEmail(email);
        u.setDisplayName(name != null && !name.isBlank() ? name.trim() : email.substring(0, email.indexOf('@')));
        u.setLastLoginAt(OffsetDateTime.now());
        u = users.save(u);

        AuthIdentity id = new AuthIdentity();
        id.setUserId(u.getId());
        id.setProvider(PASSWORD);
        id.setProviderSubject(email);
        id.setEmail(email);
        id.setPasswordHash(encoder.encode(password));
        id.setPasswordChangedAt(OffsetDateTime.now());
        identities.save(id);

        audit.log(null, u.getId(), "USER", u.getId(), "REGISTER", Map.of("method", PASSWORD));
        sendVerification(u);
        return session(u, false);
    }

    /** Sign in with user ID + password. */
    @Transactional(noRollbackFor = ApiException.class) // failed attempts must be saved even though we throw
    public Session login(String rawLoginId, String password) {
        String loginId = normalize(rawLoginId);
        AuthIdentity id = identities.findByProviderAndProviderSubject(PASSWORD, loginId).orElse(null);
        if (id == null || id.getPasswordHash() == null) {
            encoder.matches(password == null ? "" : password, dummyHash); // same timing as a real check
            throw new ApiException(HttpStatus.UNAUTHORIZED, INVALID_LOGIN);
        }
        OffsetDateTime now = OffsetDateTime.now();
        if (id.getLockedUntil() != null && id.getLockedUntil().isAfter(now)) {
            long minutes = Math.max(1, Duration.between(now, id.getLockedUntil()).toMinutes() + 1);
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many wrong passwords. Try again in " + minutes + " minute" + (minutes == 1 ? "" : "s") + ", or use 'Forgot password'.");
        }
        if (!encoder.matches(password == null ? "" : password, id.getPasswordHash())) {
            int failed = id.getFailedAttempts() + 1;
            id.setFailedAttempts(failed);
            if (failed >= MAX_FAILED) {
                id.setLockedUntil(now.plus(LOCK));
                id.setFailedAttempts(0);
                audit.log(null, id.getUserId(), "USER", id.getUserId(), "LOGIN_LOCKED", Map.of("minutes", LOCK.toMinutes()));
            } else {
                audit.log(null, id.getUserId(), "USER", id.getUserId(), "LOGIN_FAILED", Map.of("attempt", failed));
            }
            throw new ApiException(HttpStatus.UNAUTHORIZED, INVALID_LOGIN);
        }
        User u = users.findById(id.getUserId()).orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, INVALID_LOGIN));
        if (!"ACTIVE".equals(u.getStatus())) throw ApiException.forbidden("Account is not active");
        id.setFailedAttempts(0);
        id.setLockedUntil(null);
        u.setLastLoginAt(now);
        audit.log(null, u.getId(), "USER", u.getId(), "LOGIN", Map.of("method", PASSWORD));
        if (u.getEmailVerifiedAt() != null) team.acceptPendingInvites(u.getId(), u.getEmail(), "VERIFIED");
        return session(u, id.isMustChangePassword());
    }

    /**
     * Google sign-in (email already verified by Google). Links to an existing account with the same email,
     * marks the email verified, and applies pre-hijack protection.
     */
    @Transactional
    public Session googleLogin(String sub, String rawEmail, String name, String picture) {
        String email = normalize(rawEmail);
        AuthIdentity g = identities.findByProviderAndProviderSubject("GOOGLE", sub).orElse(null);
        User u;
        if (g != null) {
            u = users.findById(g.getUserId()).orElseThrow(() -> ApiException.notFound("User"));
        } else {
            u = users.findFirstByEmailIgnoreCaseOrderByIdAsc(email).orElse(null);
            if (u != null && u.getEmailVerifiedAt() == null) {
                // Someone registered this address with a password but never proved they own it. The Google user
                // does own it: keep the account for them and switch off the unproven password.
                AuthIdentity pw = identities.findFirstByUserIdAndProviderOrderByIdAsc(u.getId(), PASSWORD).orElse(null);
                if (pw != null && pw.getPasswordHash() != null) {
                    pw.setPasswordHash(null);
                    pw.setMustChangePassword(false);
                    u.setTokenVersion(u.getTokenVersion() + 1); // end the other person's sessions
                    audit.log(null, u.getId(), "USER", u.getId(), "UNVERIFIED_PASSWORD_DISABLED", Map.of("reason", "google-owner-signed-in"));
                }
            }
            if (u == null) {
                u = new User();
                u.setEmail(email);
                u.setDisplayName(name != null ? name : email);
                u = users.save(u);
            }
            g = new AuthIdentity();
            g.setUserId(u.getId());
            g.setProvider("GOOGLE");
            g.setProviderSubject(sub);
            g.setEmail(email);
            identities.save(g);
            audit.log(null, u.getId(), "USER", u.getId(), "GOOGLE_LINKED", null);
        }
        if (!"ACTIVE".equals(u.getStatus())) throw ApiException.forbidden("Account is not active");
        if (u.getEmailVerifiedAt() == null && email.equalsIgnoreCase(u.getEmail())) u.setEmailVerifiedAt(OffsetDateTime.now());
        if (name != null && (u.getDisplayName() == null || u.getDisplayName().equals(u.getEmail()))) u.setDisplayName(name);
        if (picture != null) u.setAvatarUrl(picture);
        u.setLastLoginAt(OffsetDateTime.now());
        team.acceptPendingInvites(u.getId(), email, "GOOGLE");
        return session(u, false);
    }

    /** Signed-in user links Google ("Verify with Google" / "Add Google sign-in"). Google email must match. */
    @Transactional
    public void linkGoogle(Long userId, String sub, String rawEmail) {
        String email = normalize(rawEmail);
        User u = userService.get(userId);
        AuthIdentity existing = identities.findByProviderAndProviderSubject("GOOGLE", sub).orElse(null);
        if (existing != null && !existing.getUserId().equals(userId)) {
            throw ApiException.conflict("This Google account is already linked to another DigitalOffice account");
        }
        if (u.getEmail() == null || !u.getEmail().equalsIgnoreCase(email)) {
            throw ApiException.badRequest("Use the Google account for " + u.getEmail() + " (you chose " + email + ")");
        }
        if (existing == null) {
            AuthIdentity g = new AuthIdentity();
            g.setUserId(userId);
            g.setProvider("GOOGLE");
            g.setProviderSubject(sub);
            g.setEmail(email);
            identities.save(g);
        }
        if (u.getEmailVerifiedAt() == null) u.setEmailVerifiedAt(OffsetDateTime.now());
        audit.log(null, userId, "USER", userId, "GOOGLE_LINKED", null);
        team.acceptPendingInvites(userId, email, "GOOGLE");
    }

    // ------------------------------------------------------------------ email verification

    @Transactional
    public Map<String, Object> resendVerification(Long userId) {
        User u = userService.get(userId);
        if (u.getEmailVerifiedAt() != null) return Map.of("status", "ALREADY_VERIFIED");
        if (u.getEmail() == null || !EMAIL.matcher(u.getEmail()).matches()) throw ApiException.badRequest("Your account has no email address");
        if (tokens.recentCount(userId, EmailTokenService.VERIFY) >= MAX_LINKS_PER_HOUR) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many verification emails. Please wait an hour and try again.");
        }
        sendVerification(u);
        return Map.of("status", "SENT", "email", u.getEmail());
    }

    @Transactional
    public Map<String, Object> verifyEmail(String token) {
        EmailTokenService.Consumed c = tokens.consume(token, EmailTokenService.VERIFY);
        User u = userService.get(c.userId());
        if (u.getEmail() == null || !u.getEmail().equalsIgnoreCase(c.email())) {
            throw ApiException.badRequest("This link was for a different email address. Request a new one.");
        }
        if (u.getEmailVerifiedAt() == null) u.setEmailVerifiedAt(OffsetDateTime.now());
        audit.log(null, u.getId(), "USER", u.getId(), "EMAIL_VERIFIED", Map.of("method", "LINK"));
        int joined = team.acceptPendingInvites(u.getId(), u.getEmail(), "VERIFIED");
        return Map.of("status", "VERIFIED", "email", u.getEmail(), "joinedBusinesses", joined);
    }

    private void sendVerification(User u) {
        String raw = tokens.create(u.getId(), EmailTokenService.VERIFY, u.getEmail(), VERIFY_TTL);
        String link = mail.link("/verify-email?token=" + raw);
        mail.sendAfterCommit(u.getEmail(), "Verify your email for DigitalOffice",
                "Hello " + u.getDisplayName() + ",\n\n"
                        + "Please confirm that this is your email address by opening the link below:\n\n" + link + "\n\n"
                        + "The link is valid for 24 hours. If you did not create a DigitalOffice account, ignore this email.\n\n"
                        + "DigitalOffice.work");
    }

    // ------------------------------------------------------------------ passwords

    /** Always answers the same way, so it cannot be used to find out which emails have accounts. */
    @Transactional
    public void forgotPassword(String rawEmail) {
        String email = normalize(rawEmail);
        AuthIdentity id = identities.findByProviderAndProviderSubject(PASSWORD, email).orElse(null);
        User u = id != null ? users.findById(id.getUserId()).orElse(null) : null;
        // The link goes to the account's own email address. Opening it proves ownership of that inbox, so it is
        // safe even for unverified accounts: whoever reads the inbox gets the account, and the reset ends all
        // other sessions (protects a real owner whose address someone else registered first).
        if (u == null || u.getEmail() == null || !u.getEmail().equalsIgnoreCase(email) || !"ACTIVE".equals(u.getStatus())) {
            return;
        }
        if (tokens.recentCount(u.getId(), EmailTokenService.RESET) >= MAX_LINKS_PER_HOUR) return;
        String raw = tokens.create(u.getId(), EmailTokenService.RESET, u.getEmail(), RESET_TTL);
        mail.sendAfterCommit(u.getEmail(), "Reset your DigitalOffice password",
                "Hello " + u.getDisplayName() + ",\n\nSomeone (hopefully you) asked to reset your DigitalOffice password. "
                        + "Open this link to choose a new one:\n\n" + mail.link("/reset-password?token=" + raw) + "\n\n"
                        + "The link is valid for 1 hour and works once. If you did not ask for this, ignore this email; "
                        + "your password stays the same.\n\nDigitalOffice.work");
        audit.log(null, u.getId(), "USER", u.getId(), "PASSWORD_RESET_REQUESTED", null);
    }

    @Transactional
    public void resetPassword(String token, String newPassword) {
        PasswordPolicy.check(newPassword, null); // before using up the link: a weak password must not burn it
        EmailTokenService.Consumed c = tokens.consume(token, EmailTokenService.RESET);
        AuthIdentity id = identities.findFirstByUserIdAndProviderOrderByIdAsc(c.userId(), PASSWORD)
                .orElseThrow(() -> ApiException.badRequest("This account has no password sign-in"));
        PasswordPolicy.check(newPassword, id.getProviderSubject());
        setPassword(id, newPassword, false);
        audit.log(null, c.userId(), "USER", c.userId(), "PASSWORD_RESET", Map.of("method", "EMAIL_LINK"));
        // The link was opened from this inbox: the email is proven.
        User u = userService.get(c.userId());
        if (u.getEmailVerifiedAt() == null && u.getEmail() != null && u.getEmail().equalsIgnoreCase(c.email())) {
            u.setEmailVerifiedAt(OffsetDateTime.now());
            team.acceptPendingInvites(u.getId(), u.getEmail(), "VERIFIED");
        }
    }

    /** Signed-in user changes their password (also completes a "must change password" sign-in). Returns a fresh session. */
    @Transactional
    public Session changePassword(Long userId, String currentPassword, String newPassword) {
        AuthIdentity id = identities.findFirstByUserIdAndProviderOrderByIdAsc(userId, PASSWORD)
                .orElseThrow(() -> ApiException.badRequest("This account has no password yet. Use 'Set password'."));
        if (id.getPasswordHash() == null || !encoder.matches(currentPassword == null ? "" : currentPassword, id.getPasswordHash())) {
            throw ApiException.badRequest("Current password is not correct");
        }
        if (encoder.matches(newPassword == null ? "" : newPassword, id.getPasswordHash())) {
            throw ApiException.badRequest("The new password must be different from the current one");
        }
        PasswordPolicy.check(newPassword, id.getProviderSubject());
        setPassword(id, newPassword, false);
        audit.log(null, userId, "USER", userId, "PASSWORD_CHANGED", null);
        return session(userService.get(userId), false);
    }

    /**
     * Signed-in user without a usable password (e.g. Google-only) adds password sign-in. The user ID is their email,
     * so the email must be verified (Google users always are).
     */
    @Transactional
    public Session setInitialPassword(Long userId, String newPassword) {
        User u = userService.get(userId);
        if (u.getEmailVerifiedAt() == null || u.getEmail() == null) throw ApiException.badRequest("Verify your email first");
        String loginId = normalize(u.getEmail());
        AuthIdentity id = identities.findFirstByUserIdAndProviderOrderByIdAsc(userId, PASSWORD).orElse(null);
        if (id != null && id.getPasswordHash() != null) throw ApiException.badRequest("You already have a password. Use 'Change password'.");
        AuthIdentity other = identities.findByProviderAndProviderSubject(PASSWORD, loginId).orElse(null);
        if (other != null && !other.getUserId().equals(userId)) throw ApiException.conflict("This user ID is already used by another account");
        PasswordPolicy.check(newPassword, loginId);
        if (id == null) {
            id = other != null ? other : new AuthIdentity();
            id.setUserId(userId);
            id.setProvider(PASSWORD);
            id.setProviderSubject(loginId);
            id.setEmail(u.getEmail());
        }
        setPassword(id, newPassword, false);
        identities.save(id);
        audit.log(null, userId, "USER", userId, "PASSWORD_SET", null);
        return session(u, false);
    }

    /** Used by TeamService (owner/admin adds staff) and the reset script. Ends existing sessions. */
    @Transactional
    public void setPassword(AuthIdentity id, String newPassword, boolean mustChange) {
        id.setPasswordHash(encoder.encode(newPassword));
        id.setMustChangePassword(mustChange);
        id.setFailedAttempts(0);
        id.setLockedUntil(null);
        id.setPasswordChangedAt(OffsetDateTime.now());
        User u = userService.get(id.getUserId());
        u.setTokenVersion(u.getTokenVersion() + 1);
    }

    /** Creates a user with a PASSWORD identity (no email verification: used for owner-created staff accounts). */
    @Transactional
    public User createManagedUser(String rawLoginId, String name, String tempPassword, Long businessId) {
        String loginId = normalize(rawLoginId);
        if (!LOGIN_ID.matcher(loginId).matches()) {
            throw ApiException.badRequest("User ID: 3-100 characters, letters, digits and . _ - @ (e.g. ravi.kumar)");
        }
        if (identities.findByProviderAndProviderSubject(PASSWORD, loginId).isPresent()) {
            throw ApiException.conflict("User ID '" + loginId + "' is already taken");
        }
        User u = new User();
        u.setEmail(EMAIL.matcher(loginId).matches() ? loginId : null); // an email user ID is NOT verified by this
        u.setDisplayName(name != null && !name.isBlank() ? name.trim() : loginId);
        u.setManagedByBusinessId(businessId);
        u = users.save(u);
        AuthIdentity id = new AuthIdentity();
        id.setUserId(u.getId());
        id.setProvider(PASSWORD);
        id.setProviderSubject(loginId);
        id.setEmail(u.getEmail());
        identities.save(id);
        setPassword(id, tempPassword, true);
        return u;
    }

    // ------------------------------------------------------------------ helpers

    public Session session(User u, boolean mustChange) {
        return new Session(jwt.issue(u.getId(), u.getTokenVersion(), mustChange), userService.dto(u));
    }

    /** Sign-in methods + verification state for the My account page. */
    @Transactional(readOnly = true)
    public Map<String, Object> account(Long userId) {
        User u = userService.get(userId);
        List<AuthIdentity> ids = identities.findByUserId(userId);
        AuthIdentity pw = ids.stream().filter(i -> PASSWORD.equals(i.getProvider())).findFirst().orElse(null);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("user", userService.dto(u));
        out.put("passwordChangedAt", pw == null ? null : pw.getPasswordChangedAt());
        out.put("managed", u.getManagedByBusinessId() != null);
        out.put("emailSending", mail.enabled());
        return out;
    }
}
