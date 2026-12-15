package work.digitaloffice.auth;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import work.digitaloffice.common.ApiException;

/** One-time email links (verify email, reset password). Only SHA-256 hashes are stored. */
@Service
public class EmailTokenService {

    public static final String VERIFY = "VERIFY_EMAIL";
    public static final String RESET = "RESET_PASSWORD";
    private static final String INVALID = "This link is invalid, already used or expired. Request a new one.";

    private final JdbcTemplate jdbc;

    public EmailTokenService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Creates a new link token; earlier unused links for the same purpose stop working. Returns the raw token. */
    public String create(Long userId, String purpose, String email, Duration ttl) {
        jdbc.update("UPDATE do_email_tokens SET used_at = now() WHERE user_id = ? AND purpose = ? AND used_at IS NULL",
                userId, purpose);
        String raw = Secrets.urlToken();
        jdbc.update("INSERT INTO do_email_tokens (user_id, purpose, token_hash, email, expires_at) VALUES (?, ?, ?, ?, ?)",
                userId, purpose, Secrets.sha256Hex(raw), email, Timestamp.from(Instant.now().plus(ttl)));
        return raw;
    }

    /** Links created for this user and purpose in the last hour (rate limit). */
    public int recentCount(Long userId, String purpose) {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM do_email_tokens WHERE user_id = ? AND purpose = ? "
                + "AND created_at > now() - interval '1 hour'", Integer.class, userId, purpose);
        return n == null ? 0 : n;
    }

    public record Consumed(Long userId, String email) {}

    /** Marks the token used (row-locked, so a link works exactly once). Throws 400 if invalid / used / expired. */
    public Consumed consume(String raw, String purpose) {
        if (raw == null || raw.isBlank() || raw.length() > 200) throw ApiException.badRequest(INVALID);
        List<Object[]> rows = jdbc.query("""
                SELECT id, user_id, email FROM do_email_tokens
                WHERE token_hash = ? AND purpose = ? AND used_at IS NULL AND expires_at > now()
                FOR UPDATE
                """, (rs, i) -> new Object[]{rs.getLong(1), rs.getLong(2), rs.getString(3)}, Secrets.sha256Hex(raw.trim()), purpose);
        if (rows.isEmpty()) throw ApiException.badRequest(INVALID);
        Object[] r = rows.get(0);
        jdbc.update("UPDATE do_email_tokens SET used_at = now() WHERE id = ?", r[0]);
        return new Consumed((Long) r[1], (String) r[2]);
    }
}
