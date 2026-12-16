#!/usr/bin/env python3
"""Install POS shift cash reconciliation. Run from digitaloffice-0.8 or pass project root."""
from pathlib import Path
from datetime import datetime
import shutil, sys

ROOT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path.cwd()
B = ROOT / 'backend/src/main/java/work/digitaloffice/pos'
CHECKOUT, POS = B/'PosCheckoutController.java', B/'PosController.java'
FRONT = ROOT/'frontend/src/pages/app/POS.tsx'
MIG = ROOT/'backend/src/main/resources/db/migration/V14__pos_shift_cash_reconciliation.sql'
for f in (CHECKOUT, POS, FRONT, MIG.parent):
    if not f.exists(): raise SystemExit(f'ERROR: Missing {f}; run from digitaloffice-0.8 or pass its path.')
if MIG.exists(): raise SystemExit(f'ERROR: {MIG.name} already exists; inspect migration history first.')
c, p, f = CHECKOUT.read_text(), POS.read_text(), FRONT.read_text()
checks = [
 (c, 'jdbc.update("INSERT INTO do_pos_checkouts(business_id,request_key,invoice_id,created_by) VALUES(?,?,?,?)",', 'checkout insert'),
 (p, 'public record CloseShiftRequest(@NotNull @DecimalMin("0") BigDecimal closingCash, @Size(max=500) String notes) {}', 'close request'),
 (p, '@PostMapping("/shifts/{shiftId}/close") @Transactional', 'close endpoint'),
 (f, 'body: { closingCash: Number(closingCash || 0), notes: null }', 'frontend close payload'),
 (f, "interface Shift { id: number; terminalId: number; openedBy: number; openedAt: string; openingCash: number; status: 'OPEN' | 'CLOSED' }", 'frontend shift interface'),
]
for src, needle, label in checks:
    if needle not in src: raise SystemExit(f'ERROR: Source mismatch at {label}. No files changed.')
old_insert = '''jdbc.update("INSERT INTO do_pos_checkouts(business_id,request_key,invoice_id,created_by) VALUES(?,?,?,?)",
                businessId, req.requestKey(), saved.getId(), CurrentUser.id());'''
new_insert = '''jdbc.update("INSERT INTO do_pos_checkouts(business_id,request_key,invoice_id,created_by,shift_id) VALUES(?,?,?,?,?)",
                businessId, req.requestKey(), saved.getId(), CurrentUser.id(), req.shiftId());'''
if old_insert not in c: raise SystemExit('ERROR: checkout SQL block mismatch; no files changed.')
c = c.replace(old_insert, new_insert)
p = p.replace('public record CloseShiftRequest(@NotNull @DecimalMin("0") BigDecimal closingCash, @Size(max=500) String notes) {}',
              'public record CloseShiftRequest(@NotNull @DecimalMin("0") BigDecimal actualCash, @Size(max=500) String notes) {}')
summary = '''
 @GetMapping("/shifts/{shiftId}/cash-summary") @Transactional(readOnly=true)
 public Map<String,Object> cashSummary(@PathVariable Long businessId,@PathVariable Long shiftId) {
  access.require(businessId);
  List<Map<String,Object>> rows=jdbc.queryForList(
   "SELECT s.id,s.status,s.opening_cash AS \\"openingCash\\", " +
   "COALESCE(SUM(p.amount) FILTER (WHERE UPPER(p.mode)='CASH'),0) AS \\"cashSales\\", " +
   "COALESCE(SUM(p.amount) FILTER (WHERE UPPER(p.mode)='UPI'),0) AS \\"upiSales\\", " +
   "COALESCE(SUM(p.amount) FILTER (WHERE UPPER(p.mode)='CARD'),0) AS \\"cardSales\\", " +
   "COALESCE(SUM(p.amount),0) AS \\"totalSales\\", " +
   "s.opening_cash + COALESCE(SUM(p.amount) FILTER (WHERE UPPER(p.mode)='CASH'),0) AS \\"expectedClosingCash\\" " +
   "FROM do_pos_shifts s LEFT JOIN do_pos_checkouts c ON c.shift_id=s.id " +
   "LEFT JOIN do_invoice_payments p ON p.invoice_id=c.invoice_id " +
   "WHERE s.id=? AND s.business_id=? GROUP BY s.id,s.status,s.opening_cash", shiftId,businessId);
  if(rows.isEmpty()) throw ApiException.notFound("POS shift");
  return rows.get(0);
 }
'''
p = p.replace(' @PostMapping("/shifts/{shiftId}/close") @Transactional', summary + '\n @PostMapping("/shifts/{shiftId}/close") @Transactional')
old_close = '''  Map<String,Object> closed=jdbc.queryForMap("UPDATE do_pos_shifts SET status='CLOSED',closed_by=?,closed_at=now(),closing_cash=?,notes=?,updated_at=now() WHERE id=? AND business_id=? RETURNING id,terminal_id AS \\"terminalId\\",opened_by AS \\"openedBy\\",opened_at AS \\"openedAt\\",opening_cash AS \\"openingCash\\",closed_by AS \\"closedBy\\",closed_at AS \\"closedAt\\",closing_cash AS \\"closingCash\\",status,notes",userId,req.closingCash(),req.notes(),shiftId,businessId);
  audit.log(businessId,userId,"POS_SHIFT",shiftId,"CLOSE",Map.of("closingCash",req.closingCash())); return closed;'''
new_close = '''  Map<String,Object> totals=cashSummary(businessId,shiftId);
  BigDecimal expected=(BigDecimal)totals.get("expectedClosingCash");
  BigDecimal variance=req.actualCash().subtract(expected);
  Map<String,Object> closed=jdbc.queryForMap("UPDATE do_pos_shifts SET status='CLOSED',closed_by=?,closed_at=now(),closing_cash=?,expected_closing_cash=?,cash_variance=?,notes=?,updated_at=now() WHERE id=? AND business_id=? RETURNING id,terminal_id AS \\"terminalId\\",opened_by AS \\"openedBy\\",opened_at AS \\"openedAt\\",opening_cash AS \\"openingCash\\",closed_by AS \\"closedBy\\",closed_at AS \\"closedAt\\",closing_cash AS \\"closingCash\\",expected_closing_cash AS \\"expectedClosingCash\\",cash_variance AS \\"cashVariance\\",status,notes",userId,req.actualCash(),expected,variance,req.notes(),shiftId,businessId);
  audit.log(businessId,userId,"POS_SHIFT",shiftId,"CLOSE",Map.of("actualCash",req.actualCash(),"expectedClosingCash",expected,"cashVariance",variance)); return closed;'''
if old_close not in p: raise SystemExit('ERROR: close SQL block mismatch; no files changed.')
p = p.replace(old_close, new_close)
f = f.replace("interface Shift { id: number; terminalId: number; openedBy: number; openedAt: string; openingCash: number; status: 'OPEN' | 'CLOSED' }",
              "interface Shift { id: number; terminalId: number; openedBy: number; openedAt: string; openingCash: number; status: 'OPEN' | 'CLOSED' }\ninterface ShiftCashSummary { openingCash: number; cashSales: number; upiSales: number; cardSales: number; totalSales: number; expectedClosingCash: number }")
f = f.replace("const [closingCash, setClosingCash] = useState('');", "const [closingCash, setClosingCash] = useState('');\n  const [cashSummary, setCashSummary] = useState<ShiftCashSummary | null>(null);")
f = f.replace('body: { closingCash: Number(closingCash || 0), notes: null }', 'body: { actualCash: Number(closingCash || 0), notes: null }')
f = f.replace("setShift(null); setClosingCash(''); setCart([]);", "setShift(null); setClosingCash(''); setCashSummary(null); setCart([]);")
poll = '''
  useEffect(() => {
    if (!shift) { setCashSummary(null); return; }
    let alive = true;
    const loadSummary = async () => {
      try { const data = await api<ShiftCashSummary>(biz(`/pos/shifts/${shift.id}/cash-summary`)); if (alive) setCashSummary(data); }
      catch (e) { if (alive) setError(errorMessage(e)); }
    };
    void loadSummary();
    const timer = window.setInterval(() => { void loadSummary(); }, 15000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [shift?.id]);
'''
anchor = '  useEffect(() => {\n    const onKey = (event: KeyboardEvent) => {'
if anchor not in f: raise SystemExit('ERROR: keyboard effect anchor mismatch; no files changed.')
f = f.replace(anchor, poll + '\n' + anchor)
old_ui = '''{shift ? <div className="flex min-h-11 items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3"><div><Badge tone="green" dot>Shift open</Badge><div className="mt-1 text-xs text-emerald-800">Opening cash {inr(shift.openingCash)}</div></div><div className="flex items-center gap-2"><input className={`${inputCls} max-w-32`} type="number" min="0" step="0.01" placeholder="Closing cash" value={closingCash} onChange={e => setClosingCash(e.target.value)} aria-label="Closing cash"/><Button variant="secondary" onClick={closeShift} loading={busy} disabled={closingCash === ''}>Close shift</Button></div></div> : <Field label="Opening cash"><input className={inputCls} type="number" min="0" step="0.01" value={openingCash} onChange={e => setOpeningCash(e.target.value)} /></Field>}'''
new_ui = '''{shift ? <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3"><div className="flex flex-wrap items-end justify-between gap-2"><div><Badge tone="green" dot>Shift open</Badge><div className="mt-1 text-xs text-emerald-800">Opening cash {inr(shift.openingCash)}</div></div><div className="flex items-end gap-2"><Field label="Actual cash counted"><input className={`${inputCls} w-36`} type="number" min="0" step="0.01" placeholder="Counted cash" value={closingCash} onChange={e => setClosingCash(e.target.value)} aria-label="Actual cash counted"/></Field><Button variant="secondary" onClick={closeShift} loading={busy} disabled={closingCash === '' || !cashSummary}>Close shift</Button></div></div>{cashSummary ? <div className="grid grid-cols-2 gap-2 text-xs text-emerald-950 sm:grid-cols-3"><div>Cash sales <b className="block">{inr(cashSummary.cashSales)}</b></div><div>UPI sales <b className="block">{inr(cashSummary.upiSales)}</b></div><div>Card sales <b className="block">{inr(cashSummary.cardSales)}</b></div><div>Total sales <b className="block">{inr(cashSummary.totalSales)}</b></div><div className="col-span-2 rounded-lg bg-white/70 p-2 sm:col-span-1">Expected drawer cash <b className="block text-base">{inr(cashSummary.expectedClosingCash)}</b></div></div> : <div className="text-xs text-emerald-800">Loading shift sales summary…</div>}</div> : <Field label="Opening cash"><input className={inputCls} type="number" min="0" step="0.01" value={openingCash} onChange={e => setOpeningCash(e.target.value)} /></Field>}'''
if old_ui not in f: raise SystemExit('ERROR: POS shift UI anchor mismatch; no files changed.')
f = f.replace(old_ui, new_ui)
if 'req.shiftId());' not in c or 'expected_closing_cash' not in p or 'cash-summary' not in p or 'cashSummary' not in f:
    raise SystemExit('ERROR: Internal validation failed; no files changed.')

stamp = datetime.now().strftime('%Y%m%d-%H%M%S')
backup = ROOT / f'.pos-shift-cash-backup-{stamp}'
backup.mkdir()
for src in (CHECKOUT, POS, FRONT): shutil.copy2(src, backup/src.name)
migration = '''-- New POS checkout records are tied to the exact shift that processed them.
ALTER TABLE do_pos_checkouts ADD COLUMN shift_id BIGINT REFERENCES do_pos_shifts(id);
CREATE INDEX ix_pos_checkouts_shift ON do_pos_checkouts(shift_id);

-- closing_cash remains the actual counted cash; persist expected cash and variance separately.
ALTER TABLE do_pos_shifts
  ADD COLUMN expected_closing_cash NUMERIC(14,2),
  ADD COLUMN cash_variance NUMERIC(14,2);
'''
try:
    CHECKOUT.write_text(c); POS.write_text(p); FRONT.write_text(f); MIG.write_text(migration)
except Exception:
    for src in (CHECKOUT, POS, FRONT): shutil.copy2(backup/src.name, src)
    if MIG.exists(): MIG.unlink()
    raise
print('Installed POS shift cash reconciliation.')
print(f'Backup directory: {backup}')
print(f'Flyway migration: {MIG}')
print('Historical checkout rows remain shift_id NULL; their shift assignment is not guessed.')
print('Customer cash refunds are not subtracted; no verified POS refund flow was found in the reviewed code.')
print('Run backend tests and frontend build before deploying.')

