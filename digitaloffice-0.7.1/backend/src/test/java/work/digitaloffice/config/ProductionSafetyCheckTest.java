package work.digitaloffice.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.Test;

class ProductionSafetyCheckTest {

    private static final String GOOD_SECRET = "Q3v9Lr7XkP2mZt8WbN4cHs6YdJ1fGa5Ue0iOoRqTyVwXzBnM"; // 48 chars, varied
    private static final String GOOD_DB = "pS7#kd92LmQx41vZ";

    private static AppProperties props(String env, boolean devLogin, String secret, List<String> origins) {
        return new AppProperties(env, new AppProperties.Jwt(secret, 480), new AppProperties.Google(""),
                new AppProperties.Auth(devLogin), new AppProperties.Cors(origins));
    }

    @Test
    void goodProductionConfigHasNoProblems() {
        var p = props("prod", false, GOOD_SECRET, List.of("https://app.example.in"));
        assertThat(ProductionSafetyCheck.problems(p, GOOD_DB)).isEmpty();
        new ProductionSafetyCheck(p, GOOD_DB).afterPropertiesSet(); // does not throw
    }

    @Test
    void devLoginRejectedInProduction() {
        var p = props("prod", true, GOOD_SECRET, List.of("https://app.example.in"));
        assertThat(ProductionSafetyCheck.problems(p, GOOD_DB)).anyMatch(s -> s.contains("DEV_LOGIN_ENABLED"));
    }

    @Test
    void sampleSecretRejected() {
        var p = props("prod", false, "change-me-dev-secret-change-me-dev-secret-0123456789", List.of("https://a.in"));
        assertThat(ProductionSafetyCheck.problems(p, GOOD_DB)).anyMatch(s -> s.contains("sample"));
    }

    @Test
    void missingShortOrRepetitiveSecretRejected() {
        assertThat(ProductionSafetyCheck.problems(props("prod", false, "", List.of("https://a.in")), GOOD_DB))
                .anyMatch(s -> s.contains("not set"));
        assertThat(ProductionSafetyCheck.problems(props("prod", false, "Short1Secret", List.of("https://a.in")), GOOD_DB))
                .anyMatch(s -> s.contains("48 bytes"));
        assertThat(ProductionSafetyCheck.problems(props("prod", false, "ab".repeat(40), List.of("https://a.in")), GOOD_DB))
                .anyMatch(s -> s.contains("predictable"));
    }

    @Test
    void defaultOrWeakDbPasswordRejected() {
        var p = props("prod", false, GOOD_SECRET, List.of("https://a.in"));
        assertThat(ProductionSafetyCheck.problems(p, "digitaloffice")).anyMatch(s -> s.contains("POSTGRES_PASSWORD"));
        assertThat(ProductionSafetyCheck.problems(p, "short")).anyMatch(s -> s.contains("POSTGRES_PASSWORD"));
        assertThat(ProductionSafetyCheck.problems(p, "")).anyMatch(s -> s.contains("not set"));
    }

    @Test
    void plainHttpOrMissingCorsRejected() {
        assertThat(ProductionSafetyCheck.problems(props("prod", false, GOOD_SECRET, List.of("http://10.0.0.1:3009")), GOOD_DB))
                .anyMatch(s -> s.contains("not HTTPS"));
        assertThat(ProductionSafetyCheck.problems(props("prod", false, GOOD_SECRET, List.of()), GOOD_DB))
                .anyMatch(s -> s.contains("CORS_ALLOWED_ORIGINS"));
    }

    @Test
    void startupFailsInProductionWithBadConfig() {
        var p = props("prod", true, "changeme", List.of("http://x"));
        assertThatThrownBy(() -> new ProductionSafetyCheck(p, "postgres").afterPropertiesSet())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Refusing to start");
    }

    @Test
    void devModeSkipsChecksAndOnlyDevAllowsDemoLogin() {
        var dev = props("dev", true, "change-me-dev-secret-change-me-dev-secret-0123456789", List.of("http://localhost:5173"));
        new ProductionSafetyCheck(dev, "digitaloffice").afterPropertiesSet(); // does not throw
        assertThat(dev.devLoginActive()).isTrue();
        assertThat(props("prod", true, GOOD_SECRET, List.of()).devLoginActive()).isFalse();
        assertThat(props(null, true, GOOD_SECRET, List.of()).devLoginActive()).isFalse();
    }
}
