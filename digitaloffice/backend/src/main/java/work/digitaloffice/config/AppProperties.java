package work.digitaloffice.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app")
public record AppProperties(Jwt jwt, Google google, Auth auth, Cors cors) {

    public record Jwt(String secret, long ttlMinutes) {}

    public record Google(String clientId) {}

    public record Auth(boolean devLoginEnabled) {}

    public record Cors(List<String> allowedOrigins) {}
}
