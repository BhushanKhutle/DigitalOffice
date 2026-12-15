package work.digitaloffice.config;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Refuses to start in production (app.env != dev) with settings that would make the system insecure:
 * dev login on, a missing / sample / short / low-variety JWT secret, the default or a weak database password,
 * or a CORS origin that is not HTTPS. All problems are reported together so they can be fixed in one go.
 */
@Component
public class ProductionSafetyCheck implements InitializingBean {

    private static final Logger log = LoggerFactory.getLogger(ProductionSafetyCheck.class);

    /** Secrets that have appeared in this project's samples or are common placeholders. */
    static final Set<String> KNOWN_BAD_SECRETS = Set.of(
            "change-me-dev-secret-change-me-dev-secret-0123456789",
            "changeme", "change-me", "secret", "jwt-secret", "password", "digitaloffice");

    static final Set<String> KNOWN_BAD_DB_PASSWORDS = Set.of(
            "digitaloffice", "postgres", "password", "changeme", "change-me", "admin", "root", "123456");

    private final AppProperties props;
    private final String dbPassword;
    private String smtpHost = "";

    public ProductionSafetyCheck(AppProperties props, @Value("${spring.datasource.password:}") String dbPassword) {
        this.props = props;
        this.dbPassword = dbPassword;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setSmtpHost(@Value("${spring.mail.host:}") String smtpHost) {
        this.smtpHost = smtpHost;
    }

    @Override
    public void afterPropertiesSet() {
        if (props.isDev()) {
            log.warn("APP_ENV=dev: development mode. Demo login {} - never expose this instance to users.",
                    props.devLoginActive() ? "ENABLED" : "disabled");
            return;
        }
        List<String> problems = problems(props, dbPassword);
        if (!problems.isEmpty()) {
            String msg = "Refusing to start in production (APP_ENV=" + props.env() + "):\n - " + String.join("\n - ", problems)
                    + "\nFix these in .env, or set APP_ENV=dev for a local development instance.";
            log.error(msg);
            throw new IllegalStateException(msg);
        }
        log.info("Production safety checks passed.");
        if (smtpHost == null || smtpHost.isBlank()) {
            log.warn("SMTP_HOST is not set: email verification and 'Forgot password' emails cannot be sent. "
                    + "Users can still verify by signing in with Google, and owners can reset staff passwords.");
        }
    }

    /** Pure function so it can be unit-tested. */
    static List<String> problems(AppProperties p, String dbPassword) {
        List<String> out = new ArrayList<>();
        if (p.auth() != null && p.auth().devLoginEnabled()) {
            out.add("DEV_LOGIN_ENABLED must be false in production");
        }
        String secret = p.jwt() == null ? null : p.jwt().secret();
        if (secret == null || secret.isBlank()) {
            out.add("JWT_SECRET is not set");
        } else {
            if (KNOWN_BAD_SECRETS.contains(secret.toLowerCase(Locale.ROOT)) || secret.toLowerCase(Locale.ROOT).contains("change-me")) {
                out.add("JWT_SECRET is a sample/placeholder value");
            }
            if (secret.getBytes(StandardCharsets.UTF_8).length < 48) {
                out.add("JWT_SECRET must be at least 48 bytes (generate with: openssl rand -base64 48)");
            }
            if (secret.chars().distinct().count() < 16) {
                out.add("JWT_SECRET is too predictable (too few distinct characters)");
            }
        }
        if (dbPassword == null || dbPassword.isBlank()) {
            out.add("POSTGRES_PASSWORD is not set");
        } else if (KNOWN_BAD_DB_PASSWORDS.contains(dbPassword.toLowerCase(Locale.ROOT)) || dbPassword.length() < 16) {
            out.add("POSTGRES_PASSWORD is a default or weak value (use 16+ random characters)");
        }
        List<String> origins = p.cors() == null || p.cors().allowedOrigins() == null ? List.of() : p.cors().allowedOrigins();
        if (origins.isEmpty()) {
            out.add("CORS_ALLOWED_ORIGINS is not set (use your https:// site address)");
        }
        for (String o : origins) {
            String origin = o.trim().toLowerCase(Locale.ROOT);
            if (!origin.startsWith("https://")) {
                out.add("CORS origin '" + o.trim() + "' is not HTTPS; production must be served over HTTPS");
            }
        }
        return out;
    }
}
