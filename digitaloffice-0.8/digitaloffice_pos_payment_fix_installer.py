#!/usr/bin/env python3
from pathlib import Path
from datetime import datetime
import shutil, sys

ROOT = Path(__file__).resolve().parent
BACKUP = ROOT / "backups" / ("pre-pos-payment-fix-" + datetime.now().strftime("%Y%m%d-%H%M%S"))

def once(s, old, new, label):
    n = s.count(old)
    if n != 1:
        raise RuntimeError(f"{label}: expected one anchor, found {n}; no changes made")
    return s.replace(old, new, 1)

def main():
    if not (ROOT / "backend/pom.xml").exists() or not (ROOT / "frontend/package.json").exists():
        raise RuntimeError("Run from digitaloffice-0.8 project root")
    rel = Path("frontend/src/pages/app/POS.tsx")
    path = ROOT / rel
    original = path.read_text(encoding="utf-8")
    s = once(original,
        "  const [amountReceived, setAmountReceived] = useState('');\n  const [splitCash, setSplitCash] = useState('');\n  const [splitDigital, setSplitDigital] = useState('');",
        "  const [splitCash, setSplitCash] = useState('');\n  const [splitDigital, setSplitDigital] = useState('');\n  const [splitDigitalMode, setSplitDigitalMode] = useState<'UPI' | 'CARD'>('UPI');\n  const [digitalConfirmed, setDigitalConfirmed] = useState(false);",
        "payment state")
    s = once(s, "  const change = Math.max(0, Number(amountReceived || 0) - totals.grand);", "  const change = 0;", "change calculation")
    s = s.replace("setAmountReceived(''); ", "").replace("setAmountReceived('');", "")

    old_tenders = '''      const tenderList = paymentMode === 'SPLIT'
        ? [
            ...(Number(splitCash) > 0 ? [{ amount: Number(splitCash), mode: 'CASH', reference: '' }] : []),
            ...(Number(splitDigital) > 0 ? [{ amount: Number(splitDigital), mode: 'UPI', reference: '' }] : []),
          ]
        : [{ amount: paymentMode === 'CASH' ? Number(amountReceived || 0) : Number(amountReceived || 0),
             mode: paymentMode, reference: '' }];'''
    new_tenders = '''      const tenderList = paymentMode === 'SPLIT'
        ? [
            ...(Number(splitCash) > 0 ? [{ amount: Number(splitCash), mode: 'CASH', reference: '' }] : []),
            ...(Number(splitDigital) > 0 ? [{ amount: Number(splitDigital), mode: splitDigitalMode, reference: '' }] : []),
          ]
        : [{ amount: totals.grand, mode: paymentMode, reference: '' }];
      const needsDigitalConfirmation = paymentMode === 'UPI' || paymentMode === 'CARD' ||
        (paymentMode === 'SPLIT' && Number(splitDigital) > 0);
      if (needsDigitalConfirmation && !digitalConfirmed) {
        throw new Error('Confirm that the UPI/Card payment was received before completing billing.');
      }'''
    s = once(s, old_tenders, new_tenders, "tender creation")

    old_ui = '''            {paymentMode === 'SPLIT' ? (
              <div className="grid grid-cols-2 gap-2">
                <Field label="Cash tender"><input className={inputCls} type="number" min="0" step="0.01" value={splitCash} onChange={e => setSplitCash(e.target.value)} placeholder="0.00" disabled={!cart.length}/></Field>
                <Field label="UPI tender"><input className={inputCls} type="number" min="0" step="0.01" value={splitDigital} onChange={e => setSplitDigital(e.target.value)} placeholder="0.00" disabled={!cart.length}/></Field>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2"><Field label={paymentMode === 'CASH' ? 'Cash received' : `${paymentMode} amount`}><input className={inputCls} type="number" min="0" step="0.01" value={amountReceived} onChange={e => setAmountReceived(e.target.value)} placeholder="0.00" disabled={!cart.length}/></Field><div className="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2"><div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Change due (cash)</div><div className="mt-1 text-lg font-bold tabular-nums text-emerald-800">{paymentMode === 'CASH' ? inr(change) : inr(0)}</div></div></div>
            )}'''
    new_ui = '''            {paymentMode === 'CASH' && (
              <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Exact cash due</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-emerald-800">{inr(totals.grand)}</div>
                <div className="mt-1 text-xs text-emerald-700">No cash-received amount entry required.</div>
              </div>
            )}
            {(paymentMode === 'UPI' || paymentMode === 'CARD') && (
              <div className="space-y-2">
                <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">Collect exactly <b>{inr(totals.grand)}</b> using {paymentMode}.</div>
                <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <input type="checkbox" checked={digitalConfirmed} onChange={e => setDigitalConfirmed(e.target.checked)} disabled={!cart.length}/>
                  <span>I confirm the {paymentMode} payment has been received. Cashier confirmation only; no gateway is connected.</span>
                </label>
              </div>
            )}
            {paymentMode === 'SPLIT' && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Cash portion"><input className={inputCls} type="number" min="0" step="0.01" value={splitCash} onChange={e => setSplitCash(e.target.value)} placeholder="0.00" disabled={!cart.length}/></Field>
                  <Field label="Digital portion"><input className={inputCls} type="number" min="0" step="0.01" value={splitDigital} onChange={e => setSplitDigital(e.target.value)} placeholder="0.00" disabled={!cart.length}/></Field>
                </div>
                <Field label="Digital method"><select className={inputCls} value={splitDigitalMode} onChange={e => setSplitDigitalMode(e.target.value as 'UPI' | 'CARD')} disabled={!cart.length}><option value="UPI">UPI</option><option value="CARD">Card</option></select></Field>
                <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <input type="checkbox" checked={digitalConfirmed} onChange={e => setDigitalConfirmed(e.target.checked)} disabled={!cart.length || Number(splitDigital) <= 0}/>
                  <span>I confirm the digital portion has been received. Cashier confirmation only.</span>
                </label>
                <div className="text-xs text-slate-500">Remaining: {inr(Math.max(0, totals.grand - Number(splitCash || 0) - Number(splitDigital || 0)))}</div>
              </div>
            )}'''
    s = once(s, old_ui, new_ui, "payment panel JSX")
    s = once(s,
        "disabled={!shift || !cart.length || busy || (paymentMode === 'SPLIT' ? (Number(splitCash || 0) + Number(splitDigital || 0) < totals.grand) : Number(amountReceived || 0) < totals.grand)}",
        "disabled={!shift || !cart.length || busy || (paymentMode === 'SPLIT' ? (Number(splitCash || 0) + Number(splitDigital || 0) < totals.grand || (Number(splitDigital || 0) > 0 && !digitalConfirmed)) : ((paymentMode === 'UPI' || paymentMode === 'CARD') && !digitalConfirmed))}",
        "complete button validation")
    s = once(s,
        "      setCart([]); setSplitCash(''); setSplitDigital('');",
        "      setCart([]); setSplitCash(''); setSplitDigital(''); setDigitalConfirmed(false);",
        "checkout reset")
    s = once(s, "onClick={() => setPaymentMode(mode)}",
        "onClick={() => { setPaymentMode(mode); setDigitalConfirmed(false); }}",
        "payment selector")

    BACKUP.mkdir(parents=True, exist_ok=True)
    backup = BACKUP / rel
    backup.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(path, backup)
    path.write_text(s, encoding="utf-8")
    print("POS PAYMENT PATCH INSTALLED")
    print("Backup:", backup)
    print("Changed:", rel)
    print("No database, deploy, restart, commit or push performed.")
    print("Validate: cd frontend && npm run build")
    print("Then: cd ../backend && mvn test")

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("PATCH ABORTED:", exc, file=sys.stderr)
        sys.exit(1)

