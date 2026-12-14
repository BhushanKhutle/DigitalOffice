package work.digitaloffice.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import work.digitaloffice.common.ApiException;

class PasswordPolicyTest {

    @Test
    void acceptsAReasonablePassword() {
        assertThat(PasswordPolicy.problems("Mango-Tree-42", "ravi@example.com")).isEmpty();
        assertThat(PasswordPolicy.problems("correct horse battery", null)).isEmpty();
    }

    @Test
    void rejectsShortEmptyAndRepetitive() {
        assertThat(PasswordPolicy.problems("Short1!", null)).anyMatch(p -> p.contains("at least 10"));
        assertThat(PasswordPolicy.problems("", null)).containsExactly("Password is required");
        assertThat(PasswordPolicy.problems(null, null)).containsExactly("Password is required");
        assertThat(PasswordPolicy.problems("aaaaaaaaaaaa", null)).anyMatch(p -> p.contains("too simple"));
    }

    @Test
    void rejectsCommonPasswordsCaseInsensitive() {
        assertThat(PasswordPolicy.problems("Password@123", null)).anyMatch(p -> p.contains("too common"));
        assertThat(PasswordPolicy.problems("QWERTYUIOP", null)).anyMatch(p -> p.contains("too common"));
    }

    @Test
    void rejectsPasswordContainingTheUserId() {
        assertThat(PasswordPolicy.problems("ravikumar2026!", "ravikumar@example.com")).anyMatch(p -> p.contains("user ID"));
        assertThat(PasswordPolicy.problems("x-ravi.k-2026", "ravi.k")).anyMatch(p -> p.contains("user ID"));
        // very short user IDs are not checked (would block too many passwords)
        assertThat(PasswordPolicy.problems("ab-Mango-Tree", "ab")).isEmpty();
    }

    @Test
    void rejectsTooLong() {
        assertThat(PasswordPolicy.problems("a1".repeat(70), null)).anyMatch(p -> p.contains("at most 128"));
    }

    @Test
    void checkThrowsWithAllProblems() {
        assertThatThrownBy(() -> PasswordPolicy.check("short", null))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("at least 10");
    }

    @Test
    void temporaryPasswordsAlwaysPassThePolicy() {
        for (int i = 0; i < 200; i++) {
            String p = Secrets.tempPassword();
            assertThat(p).hasSize(12);
            assertThat(PasswordPolicy.problems(p, null)).isEmpty();
            assertThat(p).doesNotContain("0", "O", "1", "l", "I");
        }
    }

    @Test
    void tokensAreRandomAndHashesStable() {
        String a = Secrets.urlToken();
        String b = Secrets.urlToken();
        assertThat(a).isNotEqualTo(b).hasSize(43).matches("[A-Za-z0-9_-]+");
        assertThat(Secrets.sha256Hex("abc")).isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }
}
