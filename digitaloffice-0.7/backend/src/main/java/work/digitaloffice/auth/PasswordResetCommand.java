package work.digitaloffice.auth;

import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import work.digitaloffice.common.AuditService;
import work.digitaloffice.user.AuthIdentity;
import work.digitaloffice.user.AuthIdentityRepository;

/**
 * Server-side emergency reset (e.g. the owner forgot the password and no email is configured).
 * Runs only when started with --app.reset-password-for=<user ID>; prints a temporary password and exits.
 * Used by scripts/reset-password.sh. Not reachable over HTTP.
 */
@Component
public class PasswordResetCommand implements ApplicationRunner {

    private final String loginId;
    private final AuthIdentityRepository identities;
    private final AccountService accounts;
    private final AuditService audit;
    private final TransactionTemplate tx;
    private final ConfigurableApplicationContext ctx;

    public PasswordResetCommand(@Value("${app.reset-password-for:}") String loginId, AuthIdentityRepository identities,
                                AccountService accounts, AuditService audit, TransactionTemplate tx,
                                ConfigurableApplicationContext ctx) {
        this.loginId = loginId;
        this.identities = identities;
        this.accounts = accounts;
        this.audit = audit;
        this.tx = tx;
        this.ctx = ctx;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (loginId == null || loginId.isBlank()) return;
        String id = AccountService.normalize(loginId);
        String temp = tx.execute(status -> {
            AuthIdentity pw = identities.findByProviderAndProviderSubject(AccountService.PASSWORD, id).orElse(null);
            if (pw == null) return null;
            String t = Secrets.tempPassword();
            accounts.setPassword(pw, t, true);
            audit.log(null, pw.getUserId(), "USER", pw.getUserId(), "PASSWORD_RESET", Map.of("method", "SERVER_SCRIPT"));
            return t;
        });
        int code;
        if (temp == null) {
            System.out.println("\nNo password sign-in found for user ID '" + id + "'.\n");
            code = 1;
        } else {
            System.out.println("\n==============================================================");
            System.out.println(" User ID:            " + id);
            System.out.println(" Temporary password: " + temp);
            System.out.println(" The user must choose a new password at the next sign-in.");
            System.out.println(" All existing sessions of this user have been signed out.");
            System.out.println("==============================================================\n");
            code = 0;
        }
        System.exit(SpringApplication.exit(ctx, () -> code));
    }
}
