#!/usr/bin/env python3
"""Add shared A4/Thermal print preferences and POS post-checkout print navigation.

Run from digitaloffice-0.8 project root:
    python3 scripts/pos_print_management_patch.py
"""
from pathlib import Path
from datetime import datetime
import shutil
import sys

ROOT = Path(".")
FILES = {
    "settings": ROOT / "frontend/src/lib/docSettings.ts",
    "layout": ROOT / "frontend/src/pages/app/DocumentLayoutSettings.tsx",
    "admin": ROOT / "frontend/src/pages/app/PosAdmin.tsx",
    "print": ROOT / "frontend/src/components/TaxDocumentPrint.tsx",
    "invoice": ROOT / "frontend/src/pages/app/InvoiceView.tsx",
    "pos": ROOT / "frontend/src/pages/app/POS.tsx",
}

def read(key):
    p = FILES[key]
    if not p.is_file():
        raise RuntimeError(f"Required file not found: {p}")
    return p.read_text(encoding="utf-8")

def replace_once(text, old, new, label):
    n = text.count(old)
    if n != 1:
        raise RuntimeError(f"{label}: expected exactly one match, found {n}. No files have been written.")
    return text.replace(old, new, 1)

def main():
    src = {k: read(k) for k in FILES}
    out = dict(src)

    # Shared business setting; old documentSettings JSON remains backward compatible.
    out["settings"] = replace_once(
        out["settings"],
        "export interface DocSettings {\n",
        "export interface DocSettings {\n  /** Shared invoice/receipt print format for POS and regular invoices. */\n  printFormat: 'A4' | 'THERMAL';\n",
        "add printFormat to DocSettings",
    )
    out["settings"] = replace_once(
        out["settings"],
        "export const DEFAULT_DOC_SETTINGS: DocSettings = {\n",
        "export const DEFAULT_DOC_SETTINGS: DocSettings = {\n  printFormat: 'A4',\n",
        "set default print format",
    )

    # Business Profile: explicit Print Management card.
    out["layout"] = replace_once(
        out["layout"],
        "          <Card title=\"Footer\">\n",
        """          <Card title="Print management">
            <p className="mb-3 text-sm text-slate-600">
              Choose the default format used for POS receipts and regular invoices across this business.
            </p>
            <Field label="Printer format">
              <Segmented value={s.printFormat} onChange={(v) => set('printFormat', v)}
                options={[['A4', 'A4 · Full-page'], ['THERMAL', 'Thermal · Receipt']]} />
            </Field>
            <p className="mt-2 text-xs text-slate-500">
              A4 prints a full-page invoice. Thermal uses a narrow receipt layout for 80 mm thermal receipt printers.
            </p>
          </Card>

          <Card title="Footer">
""",
        "add Business Profile print management",
    )

    # POS Management: edit the same shared business setting through existing document-settings endpoint.
    out["admin"] = replace_once(
        out["admin"],
        "import { useBizPath, useBusiness, type Role } from '../../lib/business';\n",
        "import { useBizPath, useBusiness, type Role } from '../../lib/business';\nimport { docSettingsOf, type DocSettings } from '../../lib/docSettings';\nimport type { Business } from '../../lib/types';\n",
        "add POS admin print settings imports",
    )
    out["admin"] = replace_once(
        out["admin"],
        "  const [notice, setNotice] = useState('');\n",
        "  const [notice, setNotice] = useState('');\n  const [printFormat, setPrintFormat] = useState<'A4' | 'THERMAL'>(() => docSettingsOf(business).printFormat);\n",
        "add POS admin print format state",
    )
    out["admin"] = replace_once(
        out["admin"],
        "  useEffect(() => {\n    if (business && canManage) void loadBase();\n",
        "  useEffect(() => {\n    setPrintFormat(docSettingsOf(business).printFormat);\n  }, [business?.id, business?.documentSettings]);\n\n  useEffect(() => {\n    if (business && canManage) void loadBase();\n",
        "sync POS admin print format",
    )
    out["admin"] = replace_once(
        out["admin"],
        "  const savePermissions = async () => {\n",
        """  const savePrintFormat = async () => {
    if (!business || !canManage) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const settings: DocSettings = { ...docSettingsOf(business), printFormat };
      await api<Business>(`/businesses/${business.id}/document-settings`, {
        method: 'PUT',
        body: { logoDataUrl: business.logoDataUrl || null, settings: JSON.stringify(settings) },
      });
      await refreshBusiness();
      setNotice(`Default printer format saved: ${printFormat === 'A4' ? 'A4 full-page' : 'Thermal receipt'}.`);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  const refreshBusiness = async () => {
    // POS administration and Business Profile use the same persisted business document settings.
    await loadBusinessRefresh();
  };

  const savePermissions = async () => {
""",
        "add POS admin print format save handler",
    )
    # Make the refresh callback available from the existing business context.
    out["admin"] = replace_once(
        out["admin"],
        "  const { business, role } = useBusiness();\n",
        "  const { business, role, refresh: loadBusinessRefresh } = useBusiness();\n",
        "obtain business refresh callback",
    )
    out["admin"] = replace_once(
        out["admin"],
        "    {isOwner && <Card title=\"Staff module permissions\">\n",
        """    <Card title="Printer type">
      <p className="mb-3 text-sm text-slate-600">
        This is the shared default for POS-generated bills and regular invoices. Changing it here also updates Business Profile print management.
      </p>
      <Field label="Default print format">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setPrintFormat('A4')}
            className={`rounded-lg border p-3 text-left ${printFormat === 'A4' ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-200' : 'border-slate-200 bg-white'}`}>
            <span className="block text-sm font-semibold">A4</span>
            <span className="mt-1 block text-xs text-slate-500">Full-page invoice</span>
          </button>
          <button type="button" onClick={() => setPrintFormat('THERMAL')}
            className={`rounded-lg border p-3 text-left ${printFormat === 'THERMAL' ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-200' : 'border-slate-200 bg-white'}`}>
            <span className="block text-sm font-semibold">Thermal</span>
            <span className="mt-1 block text-xs text-slate-500">80 mm receipt</span>
          </button>
        </div>
      </Field>
      <div className="mt-3 flex justify-end">
        <Button onClick={() => void savePrintFormat()} loading={busy} disabled={!canManage}>Save printer setting</Button>
      </div>
    </Card>

    {isOwner && <Card title="Staff module permissions">
""",
        "add POS Management printer setting card",
    )

    # Thermal print CSS class is attached to the same document component used by all invoice views.
    out["print"] = replace_once(
        out["print"],
        "    <article className={`${preview ? '' : 'print-area '}relative mx-auto bg-white p-[12mm] text-slate-800 shadow-sm ring-1 ring-slate-200 print:shadow-none print:ring-0`} style={pageStyle}>\n",
        """    {!preview && <style>{`
      @media print {
        .thermal-print-area {
          width: 80mm !important;
          max-width: 80mm !important;
          min-width: 0 !important;
          margin: 0 !important;
          padding: 3mm !important;
          box-shadow: none !important;
          border: 0 !important;
          font-size: 9pt !important;
          line-height: 1.25 !important;
        }
        .thermal-print-area .thermal-hide { display: none !important; }
        .thermal-print-area header { display: block !important; padding: 2mm 0 !important; text-align: center !important; }
        .thermal-print-area header > div, .thermal-print-area header > div > div { text-align: center !important; }
        .thermal-print-area table { width: 100% !important; font-size: 8pt !important; }
        .thermal-print-area th, .thermal-print-area td { padding: 1.2mm 0.5mm !important; }
        .thermal-print-area section { gap: 2mm !important; }
        .thermal-print-area footer { margin-top: 3mm !important; gap: 2mm !important; }
        ${s.printFormat === 'THERMAL' ? '@page { size: 80mm auto; margin: 2mm; }' : ''}
      }
      @media print {
        .a4-print-area { width: auto !important; max-width: 210mm !important; }
      }
    `}</style>}
    <article className={`${preview ? '' : 'print-area '} ${s.printFormat === 'THERMAL' ? 'thermal-print-area' : 'a4-print-area'} relative mx-auto bg-white p-[12mm] text-slate-800 shadow-sm ring-1 ring-slate-200 print:shadow-none print:ring-0`} style={pageStyle}>
""",
        "apply selected format to printable invoice component",
    )

    # Mark non-essential full-page blocks to suppress on receipt print; keep parties, item table and totals.
    out["print"] = replace_once(
        out["print"],
        '<section className="grid grid-cols-2 border-y border-slate-300">',
        '<section className="grid grid-cols-2 border-y border-slate-300">',
        "retain invoice party section",
    )
    # A thermal receipt is still an invoice: leave all tax/party information visible.
    # Print view should show receipt width in the browser as well as in print preview.
    out["print"] = replace_once(
        out["print"],
        "const pageStyle: CSSProperties = { fontSize: FONT[s.fontSize], maxWidth: s.paperSize === 'Letter' ? '216mm' : '210mm' };",
        "const pageStyle: CSSProperties = s.printFormat === 'THERMAL'\n    ? { fontSize: 10, width: '80mm', maxWidth: '80mm', padding: '3mm' }\n    : { fontSize: FONT[s.fontSize], maxWidth: s.paperSize === 'Letter' ? '216mm' : '210mm' };",
        "set thermal receipt preview dimensions",
    )

    # InvoiceView: auto-print uses selected format (TaxDocumentPrint) and then returns to invoice list.
    out["invoice"] = replace_once(
        out["invoice"],
        "import { paymentTone } from './Invoices';\n",
        "import { paymentTone } from './Invoices';\n",
        "retain invoice imports",
    )
    out["invoice"] = replace_once(
        out["invoice"],
        "    const timer = window.setTimeout(() => window.print(), 600);\n    return () => window.clearTimeout(timer);\n",
        """    const returnTo = searchParams.get('returnTo');
    const afterPrint = () => {
      if (returnTo === 'pos-billing') navigate('/app/invoices', { replace: true });
    };
    window.addEventListener('afterprint', afterPrint);
    const timer = window.setTimeout(() => window.print(), 600);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', afterPrint);
    };
""",
        "return to invoice list after print dialog",
    )
    out["invoice"] = replace_once(
        out["invoice"],
        "  }, [inv, searchParams]);\n",
        "  }, [inv, searchParams, navigate]);\n",
        "update print effect dependencies",
    )

    # POS: use SPA navigation to the invoice, then auto-print and return to Invoice section.
    out["pos"] = replace_once(
        out["pos"],
        "import { useEffect, useMemo, useState } from 'react';\n",
        "import { useEffect, useMemo, useState } from 'react';\nimport { useNavigate } from 'react-router-dom';\n",
        "add POS navigation import",
    )
    out["pos"] = replace_once(
        out["pos"],
        "  const { business, isManager } = useBusiness();\n",
        "  const { business, isManager } = useBusiness();\n  const navigate = useNavigate();\n",
        "add POS navigate hook",
    )
    out["pos"] = replace_once(
        out["pos"],
        'onClick={() => { window.open(`/app/invoices/${completedInvoice.id}?print=1`, \'_blank\'); setCompletedInvoice(null); }}',
        'onClick={() => { const id = completedInvoice.id; setCompletedInvoice(null); navigate(`/app/invoices/${id}?print=1&returnTo=pos-billing`); }}',
        "navigate to invoice print then return to invoice list",
    )

    # Validate required expected outcomes before writing.
    checks = {
        "settings": ["printFormat: 'A4' | 'THERMAL'"],
        "layout": ["Print management", "THERMAL"],
        "admin": ["Printer type", "savePrintFormat"],
        "print": ["thermal-print-area", "@page { size: 80mm auto"],
        "invoice": ["afterprint", "returnTo === 'pos-billing'"],
        "pos": ["returnTo=pos-billing", "useNavigate"],
    }
    for key, needles in checks.items():
        for needle in needles:
            if needle not in out[key]:
                raise RuntimeError(f"Validation failed: {key} missing {needle!r}. No files have been written.")

    # Back up all changed files, then write them.
    backups = {}
    for key, new_text in out.items():
        if new_text != src[key]:
            path = FILES[key]
            backup = path.with_name(path.name + ".print-backup-" + datetime.now().strftime("%Y%m%d-%H%M%S"))
            shutil.copy2(path, backup)
            backups[key] = backup
    try:
        for key, new_text in out.items():
            if new_text != src[key]:
                with FILES[key].open("w", encoding="utf-8", newline="\n") as f:
                    f.write(new_text)
    except Exception:
        for key, backup in backups.items():
            shutil.copy2(backup, FILES[key])
        raise

    print("Shared POS / invoice print management patch applied.")
    print("Updated files:")
    for key, text in out.items():
        if text != src[key]:
            print(f"  {FILES[key]}")
    print("Backups created:")
    for b in backups.values():
        print(f"  {b}")
    print("")
    print("Features:")
    print("- Shared A4 / Thermal setting stored in existing business documentSettings JSON")
    print("- Setting editable in POS Management and Business Profile")
    print("- Shared invoice print component applies the selected format to regular and POS invoices")
    print("- POS Print Bill opens the invoice, starts browser print, then returns to /app/invoices")
    print("- Ignore closes the confirmation without printing")
    print("")
    print("Build/test required before deployment. Thermal @page size defaults to 80mm; verify printer driver paper width.")
    return 0

if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:
        print(f"PATCH FAILED: {e}")
        sys.exit(1)

