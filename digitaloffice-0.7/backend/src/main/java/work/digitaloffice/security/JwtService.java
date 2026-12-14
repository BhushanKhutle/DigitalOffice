package work.digitaloffice.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;
import javax.crypto.SecretKey;
import org.springframework.stereotype.Service;
import work.digitaloffice.config.AppProperties;

/**
 * Issues and verifies DigitalOffice session tokens (HS256).
 * Claims: sub = user id, tv = token version (sessions end when the user's version increases),
 * mcp = must change password (only /api/auth/** is allowed until the password is changed).
 */
@Service
public class JwtService {

    private static final String ISSUER = "digitaloffice.work";

    /** Verified token contents. */
    public record Session(Long userId, int tokenVersion, boolean mustChangePassword) {}

    private final SecretKey key;
    private final Duration ttl;

    public JwtService(AppProperties props) {
        String secret = props.jwt() == null ? null : props.jwt().secret();
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("JWT_SECRET is not set (generate one with: openssl rand -base64 48)");
        }
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) {
            throw new IllegalStateException("app.jwt.secret (JWT_SECRET) must be at least 32 bytes long");
        }
        this.key = Keys.hmacShaKeyFor(bytes);
        this.ttl = Duration.ofMinutes(props.jwt().ttlMinutes());
    }

    public String issue(Long userId, int tokenVersion, boolean mustChangePassword) {
        Instant now = Instant.now();
        var b = Jwts.builder()
                .subject(String.valueOf(userId))
                .issuer(ISSUER)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(ttl)))
                .claim("tv", tokenVersion);
        if (mustChangePassword) b.claim("mcp", true);
        return b.signWith(key).compact();
    }

    public Optional<Session> verify(String token) {
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(key)
                    .requireIssuer(ISSUER)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            Number tv = claims.get("tv", Number.class); // tokens issued before V9 have no "tv": version 0
            boolean mcp = Boolean.TRUE.equals(claims.get("mcp", Boolean.class));
            return Optional.of(new Session(Long.valueOf(claims.getSubject()), tv == null ? 0 : tv.intValue(), mcp));
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
