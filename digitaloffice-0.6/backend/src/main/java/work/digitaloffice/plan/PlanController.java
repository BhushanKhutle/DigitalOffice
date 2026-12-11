package work.digitaloffice.plan;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public plan catalogue. Payment gateway (Razorpay/Cashfree) order creation, webhook verification and
 * entitlement checks are Phase 4 - see README.
 */
@RestController
@RequestMapping("/api/plans")
public class PlanController {

    public record PlanFeature(String code, String name, Integer limit, String display) {}

    public record PlanView(String code, String name, String description, int pricePaise, String billingPeriod,
                           List<PlanFeature> features) {}

    private final JdbcTemplate jdbc;

    public PlanController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping
    public List<PlanView> list() {
        Map<String, PlanView> plans = new LinkedHashMap<>();
        jdbc.query("""
                SELECT p.code, p.name, p.description, p.price_paise, p.billing_period,
                       f.code AS f_code, f.name AS f_name, pf.limit_value, pf.display_value
                FROM do_plans p
                LEFT JOIN do_plan_features pf ON pf.plan_id = p.id
                LEFT JOIN do_features f ON f.id = pf.feature_id
                WHERE p.active
                ORDER BY p.sort_order, f.id
                """, rs -> {
            String code = rs.getString("code");
            PlanView plan = plans.get(code);
            if (plan == null) {
                plan = new PlanView(code, rs.getString("name"), rs.getString("description"),
                        rs.getInt("price_paise"), rs.getString("billing_period"), new ArrayList<>());
                plans.put(code, plan);
            }
            String fCode = rs.getString("f_code");
            if (fCode != null) {
                Integer limit = (Integer) rs.getObject("limit_value");
                plan.features().add(new PlanFeature(fCode, rs.getString("f_name"), limit, rs.getString("display_value")));
            }
        });
        return new ArrayList<>(plans.values());
    }
}
