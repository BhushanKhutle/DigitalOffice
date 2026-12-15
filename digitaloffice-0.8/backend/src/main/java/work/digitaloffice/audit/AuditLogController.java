package work.digitaloffice.audit;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.business.BusinessUser;

/** Owner-only, read-only view of the append-only business audit trail. */
@RestController
@RequestMapping("/api/businesses/{businessId}/audit-logs")
public class AuditLogController {
    private static final int MAX_SIZE = 200;
    private final JdbcTemplate jdbc;
    private final BusinessAccessService access;

    public AuditLogController(JdbcTemplate jdbc, BusinessAccessService access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Map<String, Object> list(
            @PathVariable Long businessId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to) {
        access.requireRole(businessId, BusinessUser.OWNER);

        int safePage = Math.max(0, page);
        int safeSize = Math.min(MAX_SIZE, Math.max(1, size));
        String e = blankToNull(entityType);
        String a = blankToNull(action);
        String f = blankToNull(from);
        String t = blankToNull(to);

        String where = " WHERE a.business_id = ? "
                + "AND (CAST(? AS VARCHAR) IS NULL OR a.entity_type = CAST(? AS VARCHAR)) "
                + "AND (CAST(? AS VARCHAR) IS NULL OR a.action = CAST(? AS VARCHAR)) "
                + "AND (CAST(? AS DATE) IS NULL OR a.created_at >= CAST(? AS DATE)) "
                + "AND (CAST(? AS DATE) IS NULL OR a.created_at < CAST(? AS DATE) + INTERVAL '1 day') ";
        Object[] filters = { businessId, e, e, a, a, f, f, t, t };
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM do_audit_logs a " + where, Long.class, filters);

        String sql = "SELECT a.id, a.created_at AS \"createdAt\", a.user_id AS \"userId\", "
                + "COALESCE(NULLIF(u.display_name, ''), u.email, 'Unknown user') AS \"userName\", "
                + "u.email AS \"userEmail\", a.entity_type AS \"entityType\", "
                + "a.entity_id AS \"entityId\", a.action, a.details::text AS details "
                + "FROM do_audit_logs a LEFT JOIN do_users u ON u.id = a.user_id "
                + where + "ORDER BY a.created_at DESC, a.id DESC LIMIT ? OFFSET ?";
        Object[] args = { businessId, e, e, a, a, f, f, t, t, safeSize, (long) safePage * safeSize };
        List<Map<String, Object>> items = jdbc.queryForList(sql, args);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("items", items);
        result.put("page", safePage);
        result.put("size", safeSize);
        result.put("total", total == null ? 0L : total);
        result.put("pages", total == null || total == 0 ? 0 : (int) Math.ceil(total / (double) safeSize));
        return result;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
