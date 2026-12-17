package work.digitaloffice.pos;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import work.digitaloffice.business.BusinessAccessService;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.common.AuditService;
import work.digitaloffice.security.CurrentUser;

@RestController
@RequestMapping("/api/businesses/{businessId}/pos")
public class PosController {
 public record TerminalRequest(@NotBlank @Pattern(regexp="^[A-Za-z0-9_-]{2,40}$") String code,
   @NotBlank @Size(max=100) String name, Boolean active) {}
 public record OpenShiftRequest(@NotNull Long terminalId, @NotNull @DecimalMin("0") BigDecimal openingCash) {}
 public record CloseShiftRequest(@NotNull @DecimalMin("0") BigDecimal actualCash, @Size(max=500) String notes) {}
 private final JdbcTemplate jdbc; private final BusinessAccessService access; private final AuditService audit;
 public PosController(JdbcTemplate jdbc, BusinessAccessService access, AuditService audit) { this.jdbc=jdbc; this.access=access; this.audit=audit; }

 @GetMapping("/terminals") @Transactional(readOnly=true)
 public List<Map<String,Object>> terminals(@PathVariable Long businessId) {
  var member=access.requirePermissionAndReturnMember(businessId, "POS");
  if ("STAFF".equals(member.getRole())) return jdbc.queryForList("SELECT t.id, t.terminal_code AS code, t.name, t.active, t.created_at AS \"createdAt\" FROM do_pos_terminals t JOIN do_pos_counter_cashiers cc ON cc.terminal_id=t.id AND cc.business_id=t.business_id AND cc.user_id=? AND cc.active=TRUE WHERE t.business_id=? AND t.active=TRUE ORDER BY t.name,t.id", CurrentUser.id(), businessId);
  return jdbc.queryForList("SELECT id, terminal_code AS code, name, active, created_at AS \"createdAt\" FROM do_pos_terminals WHERE business_id=? ORDER BY name,id", businessId);
 }
 @PostMapping("/terminals") @Transactional
 public Map<String,Object> createTerminal(@PathVariable Long businessId, @Valid @RequestBody TerminalRequest req) {
  access.requireManager(businessId);
  try {
   Map<String,Object> row=jdbc.queryForMap("INSERT INTO do_pos_terminals(business_id,terminal_code,name,active) VALUES(?,?,?,COALESCE(?,TRUE)) RETURNING id,terminal_code AS code,name,active,created_at AS \"createdAt\"",
    businessId,req.code().trim().toUpperCase(),req.name().trim(),req.active());
   audit.log(businessId,CurrentUser.id(),"POS_TERMINAL",((Number)row.get("id")).longValue(),"CREATE",Map.of("code",req.code(),"name",req.name())); return row;
  } catch(DataIntegrityViolationException e) { throw ApiException.conflict("A POS terminal with this code already exists"); }
 }
 @PutMapping("/terminals/{terminalId}") @Transactional
 public Map<String,Object> updateTerminal(@PathVariable Long businessId,@PathVariable Long terminalId,@Valid @RequestBody TerminalRequest req) {
  access.requireManager(businessId);
  // Serialize terminal deactivation with shift opening, which locks the same terminal row.
  if(jdbc.queryForList("SELECT id FROM do_pos_terminals WHERE id=? AND business_id=? FOR UPDATE",Long.class,terminalId,businessId).isEmpty()) throw ApiException.notFound("POS terminal");
  if(Boolean.FALSE.equals(req.active()) && !jdbc.queryForList("SELECT id FROM do_pos_shifts WHERE business_id=? AND terminal_id=? AND status='OPEN' LIMIT 1",Long.class,businessId,terminalId).isEmpty())
   throw ApiException.conflict("Close the open cashier shift before deactivating this POS terminal.");
  List<Map<String,Object>> rows=jdbc.queryForList("UPDATE do_pos_terminals SET name=?,active=COALESCE(?,active),updated_at=now() WHERE id=? AND business_id=? RETURNING id,terminal_code AS code,name,active,created_at AS \"createdAt\"",req.name().trim(),req.active(),terminalId,businessId);
  if(rows.isEmpty()) throw ApiException.notFound("POS terminal");
  audit.log(businessId,CurrentUser.id(),"POS_TERMINAL",terminalId,"UPDATE",Map.of("name",req.name(),"active",req.active()==null || req.active())); return rows.get(0);
 }
 @GetMapping("/shifts/active") @Transactional(readOnly=true)
 public Map<String,Object> activeShift(@PathVariable Long businessId,@RequestParam Long terminalId) {
  access.requireAssignedCounter(businessId, terminalId);
  List<Map<String,Object>> rows=jdbc.queryForList("SELECT s.id,s.terminal_id AS \"terminalId\",t.name AS \"terminalName\",s.opened_by AS \"openedBy\",s.opened_at AS \"openedAt\",s.opening_cash AS \"openingCash\",s.status FROM do_pos_shifts s JOIN do_pos_terminals t ON t.id=s.terminal_id AND t.business_id=s.business_id WHERE s.business_id=? AND s.terminal_id=? AND s.status='OPEN'",businessId,terminalId);
  return rows.isEmpty()?Map.of():rows.get(0);
 }
 @PostMapping("/shifts/open") @Transactional
 public Map<String,Object> openShift(@PathVariable Long businessId,@Valid @RequestBody OpenShiftRequest req) {
  access.requirePermission(businessId, "POS"); Long userId=CurrentUser.id();
  // Lock the terminal before rechecking assignment: assignment changes and deactivation use this same lock.
  if(jdbc.queryForList("SELECT id FROM do_pos_terminals WHERE id=? AND business_id=? AND active=TRUE FOR UPDATE",Long.class,req.terminalId(),businessId).isEmpty()) throw ApiException.notFound("Active POS terminal");
  access.requireAssignedCounter(businessId, req.terminalId());
  try {
   Map<String,Object> row=jdbc.queryForMap("INSERT INTO do_pos_shifts(business_id,terminal_id,opened_by,opening_cash) VALUES(?,?,?,?) RETURNING id,terminal_id AS \"terminalId\",opened_by AS \"openedBy\",opened_at AS \"openedAt\",opening_cash AS \"openingCash\",status",businessId,req.terminalId(),userId,req.openingCash());
   audit.log(businessId,userId,"POS_SHIFT",((Number)row.get("id")).longValue(),"OPEN",Map.of("terminalId",req.terminalId(),"openingCash",req.openingCash())); return row;
  } catch(DataIntegrityViolationException e) { throw ApiException.conflict("This terminal already has an open shift. Close it before opening another."); }
 }

 @GetMapping("/shifts/{shiftId}/cash-summary") @Transactional(readOnly=true)
 public Map<String,Object> cashSummary(@PathVariable Long businessId,@PathVariable Long shiftId) {
  access.requireShiftAccess(businessId, shiftId);
  List<Map<String,Object>> rows=jdbc.queryForList(
   "SELECT s.id,s.status,s.opening_cash AS \"openingCash\", " +
   "COALESCE(SUM(p.amount) FILTER (WHERE UPPER(p.mode)='CASH'),0) AS \"cashSales\", " +
   "COALESCE(SUM(p.amount) FILTER (WHERE UPPER(p.mode)='UPI'),0) AS \"upiSales\", " +
   "COALESCE(SUM(p.amount) FILTER (WHERE UPPER(p.mode)='CARD'),0) AS \"cardSales\", " +
   "COALESCE(SUM(p.amount),0) AS \"totalSales\", " +
   "(SELECT COALESCE(SUM(c2.change_due),0) FROM do_pos_checkouts c2 " +
   "JOIN do_invoices i2 ON i2.id=c2.invoice_id AND i2.business_id=c2.business_id " +
   "WHERE c2.shift_id=s.id AND i2.status <> 'CANCELLED') AS \"changeGiven\", " +
   "s.opening_cash + COALESCE(SUM(p.amount) FILTER (WHERE UPPER(p.mode)='CASH'),0) AS \"expectedClosingCash\" " +
   "FROM do_pos_shifts s LEFT JOIN do_pos_checkouts c ON c.shift_id=s.id " +
   "LEFT JOIN do_invoices i ON i.id=c.invoice_id AND i.business_id=c.business_id AND i.status <> 'CANCELLED' " +
   "LEFT JOIN do_invoice_payments p ON p.invoice_id=i.id AND p.reversed_at IS NULL " +
   "WHERE s.id=? AND s.business_id=? GROUP BY s.id,s.status,s.opening_cash", shiftId,businessId);
  if(rows.isEmpty()) throw ApiException.notFound("POS shift");
  return rows.get(0);
 }

 @PostMapping("/shifts/{shiftId}/close") @Transactional
 public Map<String,Object> closeShift(@PathVariable Long businessId,@PathVariable Long shiftId,@Valid @RequestBody CloseShiftRequest req) {
  var member=access.requirePermissionAndReturnMember(businessId, "POS"); Long userId=CurrentUser.id();
  access.requireShiftAccess(businessId, shiftId);
  List<Map<String,Object>> rows=jdbc.queryForList("SELECT id,opened_by,status FROM do_pos_shifts WHERE id=? AND business_id=? FOR UPDATE",shiftId,businessId);
  if(rows.isEmpty()) throw ApiException.notFound("POS shift"); Map<String,Object> current=rows.get(0);
  if(!"OPEN".equals(current.get("status"))) throw ApiException.conflict("This shift is already closed");
  long openedBy=((Number)current.get("opened_by")).longValue();
  if(openedBy!=userId && !("OWNER".equals(member.getRole()) || "ADMIN".equals(member.getRole()))) throw ApiException.forbidden("Only the cashier who opened this shift or a manager can close it");
  Map<String,Object> totals=cashSummary(businessId,shiftId);
  BigDecimal expected=(BigDecimal)totals.get("expectedClosingCash");
  BigDecimal variance=req.actualCash().subtract(expected);
  Map<String,Object> closed=jdbc.queryForMap("UPDATE do_pos_shifts SET status='CLOSED',closed_by=?,closed_at=now(),closing_cash=?,expected_closing_cash=?,cash_variance=?,notes=?,updated_at=now() WHERE id=? AND business_id=? RETURNING id,terminal_id AS \"terminalId\",opened_by AS \"openedBy\",opened_at AS \"openedAt\",opening_cash AS \"openingCash\",closed_by AS \"closedBy\",closed_at AS \"closedAt\",closing_cash AS \"closingCash\",expected_closing_cash AS \"expectedClosingCash\",cash_variance AS \"cashVariance\",status,notes",userId,req.actualCash(),expected,variance,req.notes(),shiftId,businessId);
  audit.log(businessId,userId,"POS_SHIFT",shiftId,"CLOSE",Map.of("actualCash",req.actualCash(),"expectedClosingCash",expected,"cashVariance",variance)); return closed;
 }
}
