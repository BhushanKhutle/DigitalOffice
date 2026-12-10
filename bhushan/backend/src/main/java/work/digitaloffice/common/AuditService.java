package work.digitaloffice.common;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Append-only audit trail for financial and stock operations. */
@Service
public class AuditService {

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public AuditService(JdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    public void log(Long businessId, Long userId, String entityType, Long entityId, String action, Map<String, ?> details) {
        String json;
        try {
            json = details == null ? null : mapper.writeValueAsString(details);
        } catch (JsonProcessingException e) {
            json = null;
        }
        jdbc.update(
            "INSERT INTO do_audit_logs (business_id, user_id, entity_type, entity_id, action, details) "
                + "VALUES (?, ?, ?, ?, ?, CAST(? AS jsonb))",
            businessId, userId, entityType, entityId, action, json);
    }
}
