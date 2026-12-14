package work.digitaloffice.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

/** Random tokens / temporary passwords (SecureRandom) and token hashing. */
public final class Secrets {

    private static final SecureRandom RNG = new SecureRandom();
    /** No look-alike characters (0/O, 1/l/I) so a temporary password can be read out or typed from paper. */
    private static final String TEMP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

    private Secrets() {}

    /** 256-bit URL-safe token for email links. */
    public static String urlToken() {
        byte[] b = new byte[32];
        RNG.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    /** Only this hash is stored, so a database leak does not expose working links. */
    public static String sha256Hex(String s) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** 12 characters with upper, lower and digit; always passes PasswordPolicy. */
    public static String tempPassword() {
        while (true) {
            StringBuilder sb = new StringBuilder(12);
            for (int i = 0; i < 12; i++) sb.append(TEMP_ALPHABET.charAt(RNG.nextInt(TEMP_ALPHABET.length())));
            String p = sb.toString();
            boolean upper = p.chars().anyMatch(Character::isUpperCase);
            boolean lower = p.chars().anyMatch(Character::isLowerCase);
            boolean digit = p.chars().anyMatch(Character::isDigit);
            if (upper && lower && digit && PasswordPolicy.problems(p, null).isEmpty()) return p;
        }
    }
}
