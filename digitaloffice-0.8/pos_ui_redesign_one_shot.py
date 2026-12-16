#!/usr/bin/env python3
from pathlib import Path
from datetime import datetime
import shutil, re, sys

root = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path.cwd()
pos = root / "frontend/src/pages/app/POS.tsx"
invoice = root / "frontend/src/pages/app/InvoiceView.tsx"
if not pos.is_file() or not invoice.is_file():
    raise SystemExit("Run from digitaloffice-0.8 or pass its path. POS.tsx / InvoiceView.tsx not found.")

s = pos.read_text()
v = invoice.read_text()

guards = [
    ("checkout redirect", "window.location.assign(`/app/invoices/${result.invoiceId}`);"),
    ("POS grid", 'xl:grid-cols-[190px_minmax(0,1fr)_minmax(350px,410px)]'),
    ("product cards", 'visible.filter(p => category !== \'services\' || p.product.service).map'),
    ("InvoiceView print", "onClick={() => window.print()}"),
]
for label, token in guards:
    target = s if label != "InvoiceView print" else v
    if token not in target:
        raise SystemExit(f"Source mismatch: {label}. No files changed.")

if "completedInvoice" in s or "useSearchParams" in v:
    raise SystemExit("Some redesign code appears already installed. Review files before rerunning.")

# Add post-checkout choice state and keep the cashier on the POS route.
s = s.replace(
    "const [notice, setNotice] = useState('');",
    "const [notice, setNotice] = useState('');\n  const [completedInvoice, setCompletedInvoice] = useState<{ id: number; number: string; total: number } | null>(null);"
)
s = s.replace(
    "      window.location.assign(`/app/invoices/${result.invoiceId}`);",
    "      setCompletedInvoice({ id: result.invoiceId, number: result.invoiceNumber, total: result.grandTotal });"
)

# Replace three-column category/sidebar/product/cart layout with a balanced product + cart layout.
s = s.replace(
    'xl:grid-cols-[190px_minmax(0,1fr)_minmax(350px,410px)]',
    'xl:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]'
)
start = s.find('        <aside className={`${panel} h-fit p-3`}>')
end = s.find('        <section className="min-w-0 space-y-3">', start)
if start < 0 or end < 0:
    raise SystemExit("Could not locate category sidebar boundaries. No files changed.")
s = s[:start] + s[end:]

# Compact category selector above search; category list is no longer a full-height side panel.
needle = '            <div className="mt-3"><BarcodeScanBar'
category_bar = '''            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => setCategory('all')} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${category === 'all' ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-600'}`}>All products</button>
              {categories.map(c => <button key={c.id} type="button" onClick={() => setCategory(c.id)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${category === c.id ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-600'}`}>{c.label}</button>)}
              <button type="button" onClick={() => setCategory('services')} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${category === 'services' ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-600'}`}>Services</button>
            </div>
'''
if needle not in s:
    raise SystemExit("Could not locate product toolbar. No files changed.")
s = s.replace(needle, category_bar + needle, 1)

# Keep scanner and search aligned; use a single compact row at desktop widths.
s = s.replace(
    '<div className="mt-3"><BarcodeScanBar',
    '<div className="mt-3 grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(240px,0.9fr)]"><BarcodeScanBar',
    1
)
s = s.replace(
    '<div className="relative mt-3"><span className="pointer-events-none',
    '<div className="relative"><span className="pointer-events-none',
    1
)
# Close the new toolbar grid after the search input.
s = s.replace(
    'onChange={e => setSearch(e.target.value)}/></div>\n          </div>\n          <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 2xl:grid-cols-3">',
    'onChange={e => setSearch(e.target.value)}/></div></div>\n          </div>\n          <div className="grid max-h-[calc(100vh-340px)] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 2xl:grid-cols-4">',
    1
)
# Product tiles are text-first, shorter, and do not reserve space for photos.
s = s.replace(
    'className="group flex min-h-[158px] flex-col rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-[0_2px_8px_rgba(15,23,42,0.03)] transition hover:border-blue-300 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50 sm:p-4"',
    'className="group flex min-h-[112px] flex-col rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/30 disabled:cursor-not-allowed disabled:opacity-50"',
    1
)
s = s.replace(
    '<div className="flex w-full items-start justify-between gap-2"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-lg text-blue-700">{p.product.service ? \'◇\' : \'▦\'}</span>{p.product.service ? <Badge tone="indigo">Service</Badge> : <Badge tone={p.stock <= p.product.lowStockThreshold ? \'amber\' : \'green\'}>{num(p.stock, 2)} in stock</Badge>}</div>\n              <div className="mt-3 line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-slate-800">{p.product.name}</div>\n              <div className="mt-auto flex items-end justify-between gap-2 pt-3">',
    '<div className="flex items-start justify-between gap-2"><div className="line-clamp-2 text-sm font-semibold leading-5 text-slate-800">{p.product.name}</div>{p.product.service ? <Badge tone="indigo">Service</Badge> : <span className={`shrink-0 text-[10px] font-medium ${p.stock <= p.product.lowStockThreshold ? \'text-amber-700\' : \'text-emerald-700\'}`}>{num(p.stock, 2)} left</span>}</div>\n              <div className="mt-auto flex items-end justify-between gap-2 pt-3">',
    1
)
s = s.replace(
    '<span className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white group-hover:bg-blue-700">+ Add</span>',
    '<span className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white group-hover:bg-indigo-700">+ Add</span>',
    1
)

# Make cart a full-height, independently scrollable panel on desktop.
s = s.replace(
    'xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)]',
    'xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:self-start',
    1
)

# Add the post-payment action panel. It remains on the POS screen; Print opens the invoice in a new tab.
notice_anchor = "    {notice && <Alert kind=\"info\">{notice}</Alert>}"
success_panel = '''    {completedInvoice && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-100 text-2xl text-emerald-700">✓</div>
        <h2 className="mt-3 text-center text-xl font-bold text-slate-900">Payment completed</h2>
        <p className="mt-1 text-center text-sm text-slate-500">Invoice {completedInvoice.number} · {inr(completedInvoice.total)}</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button className="w-full" onClick={() => { window.open(`/app/invoices/${completedInvoice.id}?print=1`, '_blank'); setCompletedInvoice(null); }}>Print Bill</Button>
          <Button className="w-full" variant="secondary" onClick={() => setCompletedInvoice(null)}>Ignore</Button>
        </div>
      </div>
    </div>}'''
if notice_anchor not in s:
    raise SystemExit("Could not locate POS notice insertion point. No files changed.")
s = s.replace(notice_anchor, notice_anchor + "\n" + success_panel, 1)

# Invoice page honors print=1 so Print Bill launches the existing tax-document print layout.
v = v.replace(
    "import { Link, useNavigate, useParams } from 'react-router-dom';",
    "import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';"
)
v = v.replace(
    "  const navigate = useNavigate();",
    "  const navigate = useNavigate();\n  const [searchParams] = useSearchParams();"
)
marker = "  const act = async (fn: () => Promise<Invoice>, goTo = false) => {"
auto_print = '''  useEffect(() => {
    if (!inv || searchParams.get('print') !== '1') return;
    const timer = window.setTimeout(() => window.print(), 600);
    return () => window.clearTimeout(timer);
  }, [inv, searchParams]);

'''
if marker not in v:
    raise SystemExit("Could not locate InvoiceView effect insertion point. No files changed.")
v = v.replace(marker, auto_print + marker, 1)

# Final consistency checks before writing.
for token, target in [
    ("completedInvoice", s),
    ("Print Bill", s),
    ("setCompletedInvoice({ id: result.invoiceId", s),
    ("searchParams.get('print')", v),
    ("xl:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]", s),
]:
    if token not in target:
        raise SystemExit(f"Internal validation failed: {token}. No files changed.")

stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
backup = root / f".pos-ui-redesign-backup-{stamp}"
backup.mkdir()
shutil.copy2(pos, backup / "POS.tsx")
shutil.copy2(invoice, backup / "InvoiceView.tsx")
pos.write_text(s)
invoice.write_text(v)
print("POS UI redesign installed.")
print(f"Backup directory: {backup}")
print("Changes: compact text-only product grid, horizontal categories, balanced two-column layout, Print Bill / Ignore modal.")
print("Print Bill opens the existing invoice print layout in a new tab and triggers the browser print dialog.")
print("Next run frontend typecheck/build; no deployment, commit, or push was performed.")

