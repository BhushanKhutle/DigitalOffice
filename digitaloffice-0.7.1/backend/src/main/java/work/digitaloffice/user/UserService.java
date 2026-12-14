package work.digitaloffice.user;

import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import work.digitaloffice.common.ApiException;

@Service
public class UserService {

    private final UserRepository users;
    private final AuthIdentityRepository identities;

    public UserService(UserRepository users, AuthIdentityRepository identities) {
        this.users = users;
        this.identities = identities;
    }

    /**
     * Finds the user linked to (provider, subject) or creates one. Used by the DEV login and the demo seeder.
     * The provider subject is the stable key - never the email. (Google sign-in uses AccountService.googleLogin.)
     */
    @Transactional
    public User loginWithIdentity(String provider, String subject, String email, String name, String picture) {
        AuthIdentity identity = identities.findByProviderAndProviderSubject(provider, subject).orElse(null);
        User user;
        if (identity == null) {
            user = new User();
            user.setEmail(email);
            user.setDisplayName(name != null ? name : email);
            user.setAvatarUrl(picture);
            user = users.save(user);

            identity = new AuthIdentity();
            identity.setUserId(user.getId());
            identity.setProvider(provider);
            identity.setProviderSubject(subject);
            identity.setEmail(email);
            identities.save(identity);
        } else {
            user = users.findById(identity.getUserId()).orElseThrow(() -> ApiException.notFound("User"));
            if (email != null) user.setEmail(email);
            if (name != null) user.setDisplayName(name);
            if (picture != null) user.setAvatarUrl(picture);
        }
        if (!"ACTIVE".equals(user.getStatus())) {
            throw ApiException.forbidden("Account is not active");
        }
        user.setLastLoginAt(OffsetDateTime.now());
        return user;
    }

    @Transactional
    public void markEmailVerified(Long userId) {
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        if (u.getEmailVerifiedAt() == null) u.setEmailVerifiedAt(OffsetDateTime.now());
    }

    @Transactional(readOnly = true)
    public User get(Long id) {
        return users.findById(id).orElseThrow(() -> ApiException.notFound("User"));
    }

    @Transactional(readOnly = true)
    public UserDto dto(Long userId) {
        return dto(get(userId));
    }

    /** Full view including sign-in methods (reads the identities, never exposes hashes). */
    public UserDto dto(User u) {
        List<AuthIdentity> ids = identities.findByUserId(u.getId());
        AuthIdentity pw = ids.stream().filter(i -> "PASSWORD".equals(i.getProvider())).findFirst().orElse(null);
        boolean google = ids.stream().anyMatch(i -> "GOOGLE".equals(i.getProvider()));
        return new UserDto(u.getId(), u.getEmail(), u.getDisplayName(), u.getAvatarUrl(),
                u.getEmailVerifiedAt() != null,
                pw != null && pw.isMustChangePassword(),
                pw != null && pw.getPasswordHash() != null,
                google,
                pw == null ? null : pw.getProviderSubject());
    }
}
