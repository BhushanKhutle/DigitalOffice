package work.digitaloffice.auth;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import work.digitaloffice.common.ApiException;

/**
 * Password rules (NIST SP 800-63B style: length over complexity, block common and personal passwords).
 * Pure functions so they can be unit-tested.
 */
public final class PasswordPolicy {

    public static final int MIN_LENGTH = 10;
    public static final int MAX_LENGTH = 128;

    /** Frequently used / leaked passwords that meet the length rule. Compared case-insensitively. */
    static final Set<String> COMMON = Set.of(
            "password1234", "password123", "password@123", "passw0rd123", "1234567890", "12345678910", "0987654321",
            "1111111111", "qwertyuiop", "qwerty12345", "qwerty@123", "1q2w3e4r5t", "1qaz2wsx3edc", "asdfghjkl1",
            "zxcvbnm123", "iloveyou12", "welcome123", "welcome@123", "admin12345", "admin@1234", "letmein123",
            "abc1234567", "abcd123456", "india12345", "india@1234", "bharat@123", "pass@12345", "changeme123",
            "digitaloffice", "digitaloffice1", "digitaloffice123");

    private PasswordPolicy() {}

    /** Every rule the password breaks (empty = acceptable). */
    public static List<String> problems(String password, String loginId) {
        List<String> out = new ArrayList<>();
        if (password == null || password.isEmpty()) {
            out.add("Password is required");
            return out;
        }
        if (password.length() < MIN_LENGTH) out.add("Password must be at least " + MIN_LENGTH + " characters");
        if (password.length() > MAX_LENGTH) out.add("Password must be at most " + MAX_LENGTH + " characters");
        if (password.chars().distinct().count() < 4) out.add("Password is too simple (use more different characters)");
        String lower = password.toLowerCase(Locale.ROOT);
        if (COMMON.contains(lower)) out.add("This password is too common. Choose another one");
        if (loginId != null) {
            String id = loginId.toLowerCase(Locale.ROOT);
            String local = id.contains("@") ? id.substring(0, id.indexOf('@')) : id;
            if (local.length() >= 3 && lower.contains(local)) out.add("Password must not contain your user ID");
        }
        return out;
    }

    public static void check(String password, String loginId) {
        List<String> p = problems(password, loginId);
        if (!p.isEmpty()) throw ApiException.badRequest(String.join(". ", p));
    }
}
