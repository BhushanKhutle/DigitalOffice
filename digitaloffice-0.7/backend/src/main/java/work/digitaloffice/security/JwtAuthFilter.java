package work.digitaloffice.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Reads "Authorization: Bearer <jwt>" and puts the user id into the security context, if:
 *  - the signature and expiry are valid,
 *  - the user is ACTIVE and the token version matches (a password change / reset ends older sessions).
 * A token marked "must change password" may only call /api/auth/** (403 PASSWORD_CHANGE_REQUIRED otherwise).
 */
public class JwtAuthFilter extends OncePerRequestFilter {

    private final JwtService jwtService;
    private final JdbcTemplate jdbc;

    public JwtAuthFilter(JwtService jwtService, JdbcTemplate jdbc) {
        this.jwtService = jwtService;
        this.jdbc = jdbc;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null && header.startsWith("Bearer ")) {
            JwtService.Session s = jwtService.verify(header.substring(7)).orElse(null);
            if (s != null && current(s)) {
                String path = request.getRequestURI();
                if (s.mustChangePassword() && !path.startsWith("/api/auth/")) {
                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    response.getWriter().write("{\"status\":403,\"code\":\"PASSWORD_CHANGE_REQUIRED\","
                            + "\"message\":\"Please change your temporary password first.\"}");
                    return;
                }
                var auth = new UsernamePasswordAuthenticationToken(s.userId(), null, List.of());
                SecurityContextHolder.getContext().setAuthentication(auth);
            }
        }
        chain.doFilter(request, response);
    }

    /** One primary-key lookup per request: user still active and the session not revoked. */
    private boolean current(JwtService.Session s) {
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT token_version, status FROM do_users WHERE id = ?", s.userId());
        if (rows.isEmpty()) return false;
        Map<String, Object> r = rows.get(0);
        return "ACTIVE".equals(r.get("status")) && ((Number) r.get("token_version")).intValue() == s.tokenVersion();
    }
}
