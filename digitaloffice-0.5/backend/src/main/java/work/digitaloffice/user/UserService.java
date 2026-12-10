package work.digitaloffice.user;

import java.time.OffsetDateTime;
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
     * Finds the user linked to (provider, subject) or creates one.
     * The provider subject (Google "sub") is the stable key - never the email.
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

    @Transactional(readOnly = true)
    public User get(Long id) {
        return users.findById(id).orElseThrow(() -> ApiException.notFound("User"));
    }
}
