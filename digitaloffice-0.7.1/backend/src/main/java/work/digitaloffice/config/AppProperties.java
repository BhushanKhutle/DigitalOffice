package work.digitaloffice.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param env "prod" (default) or "dev". Production refuses insecure settings at startup
 *            (see {@link ProductionSafetyCheck}); dev allows the demo login and demo data.
 */
@ConfigurationProperties(prefix = "app")
public record AppProperties(String env, Jwt jwt, Google google, Auth auth, Cors cors) {

    public record Jwt(String secret, long ttlMinutes) {}

    public record Google(String clientId) {}

    public record Auth(boolean devLoginEnabled) {}

    public record Cors(List<String> allowedOrigins) {}

    public boolean isDev() {
        return "dev".equalsIgnoreCase(env);
    }

    /** Dev login is only ever active when explicitly enabled AND running in dev. */
    public boolean devLoginActive() {
        return isDev() && auth != null && auth.devLoginEnabled();
    }
}
