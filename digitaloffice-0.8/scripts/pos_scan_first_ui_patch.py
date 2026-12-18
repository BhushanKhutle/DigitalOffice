#!/usr/bin/env python3
"""Apply the scan-first, cart-only POS terminal redesign to POS.tsx.

Run from the digitaloffice-0.8 project root:
    python3 scripts/pos_scan_first_ui_patch.py
"""
from pathlib import Path
import re
import shutil
import sys
from datetime import datetime

TARGET = Path("frontend/src/pages/app/POS.tsx")

def replace_once(source: str, pattern: str, replacement: str, label: str, flags=0) -> str:
    updated, count = re.subn(pattern, replacement, source, count=1, flags=flags)
    if count != 1:
        raise RuntimeError(f"Could not safely apply '{label}': expected one match, found {count}.")
    return updated

def main() -> int:
    if not TARGET.is_file():
        print(f"ERROR: {TARGET} not found. Run this script from the digitaloffice-0.8 project root.")
        return 1

    source = TARGET.read_text(encoding="utf-8")
    original = source

    # Replace catalogue/category filtering with search-only suggestions.
    source = replace_once(
        source,
        r"  const categories = useMemo\(\(\) => \{.*?\n  const lineCalcs = useMemo",
        """  // Search suggestions are shown only after the cashier enters a query.
  // The POS never renders a browsable product catalogue.
  const searchMatches = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [];
    return products
      .filter(({ product: p }) => p.active &&
        `${p.name} ${p.sku ?? ''} ${p.barcode ?? ''}`.toLowerCase().includes(query))
      .slice(0, 8);
  }, [products, search]);
  const lineCalcs = useMemo""",
        "remove catalogue filtering and add search-only results",
        flags=re.S,
    )

    # Clear search after a product has been selected or scanned.
    source = replace_once(
        source,
        r"  const add = \(pv: ProductView\) => \{\n    if \(!pv\.product\.service",
        """  const add = (pv: ProductView) => {
    if (!pv.product.service""",
        "locate add handler",
    )
    source = replace_once(
        source,
        r"    setError\(''\); setNotice\(''\);\n    setCart\(items => \{",
        """    setError(''); setNotice(''); setSearch('');
    setCart(items => {""",
        "clear search after adding product",
    )

    # Convert the two-column catalogue/cart view into one scan-first billing workspace.
    source = source.replace(
        '<div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">',
        '<div className="grid min-w-0 grid-cols-1 gap-4">',
        1,
    )
    if 'grid-cols-1 gap-4' not in source:
        raise RuntimeError("Could not update the POS workspace layout.")

    source = replace_once(
        source,
        r'        <section className="min-w-0 space-y-3">.*?        </section>\n\n        <aside',
        """        <section className="min-w-0">
          <div className={`${panel} p-4 sm:p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className={smallLabel}>Add products to bill</div>
                <h2 className="mt-1 text-lg font-semibold">Scan barcode or search item</h2>
              </div>
              <span className="text-xs text-slate-400">Shortcut: F2 to search</span>
            </div>
            <div className="mt-4">
              <BarcodeScanBar lookupPath={code => biz(`/products/lookup?code=${encodeURIComponent(code)}`)} onProduct={add}/>
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">⌕</span>
              <input
                id="pos-product-search"
                autoComplete="off"
                className={`${inputCls} min-h-12 pl-9 text-base`}
                placeholder="Type product name, SKU or barcode and select a match..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                disabled={!shift}
              />
            </div>
            {search.trim() && (
              <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white">
                {searchMatches.length ? searchMatches.map(p => (
                  <button
                    key={p.product.id}
                    type="button"
                    onClick={() => add(p)}
                    disabled={!p.product.service && Number(p.stock) <= 0}
                    className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 text-left last:border-b-0 hover:bg-indigo-50/60 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-slate-800">{p.product.name}</span>
                      <span className="mt-0.5 block text-xs text-slate-400">
                        {p.product.sku || 'No SKU'}{p.product.barcode ? ` · ${p.product.barcode}` : ''}
                        {!p.product.service ? ` · ${num(p.stock, 2)} in stock` : ' · Service'}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-bold tabular-nums text-slate-900">{inr(p.product.salePrice)}</span>
                      <span className="text-xs font-semibold text-indigo-600">Add to bill +</span>
                    </span>
                  </button>
                )) : (
                  <div className="px-4 py-5 text-center text-sm text-slate-500">No matching active product found.</div>
                )}
              </div>
            )}
            {!shift && <p className="mt-3 text-xs text-amber-700">Open the cashier shift to start scanning and billing.</p>}
          </div>
        </section>

        <aside""",
        "replace catalogue with scan/search-only panel",
        flags=re.S,
    )

    # Make the selected bill a full-width, normal-flow panel rather than a sticky sidebar.
    source = source.replace(
        'className={`${panel} flex min-w-0 flex-col xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:self-start`}',
        'className={`${panel} flex min-w-0 flex-col`}',
        1,
    )

    # Replace free-form quantity entry with retail-counter +/- controls.
    source = replace_once(
        source,
        r'<div className="mt-3 grid grid-cols-\[1fr_90px\] items-end gap-2">.*?</div><div className="mt-2 text-right text-sm font-bold tabular-nums">',
        """<div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Quantity</div>
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50">
                    <button type="button" aria-label={`Decrease ${line.product.product.name} quantity`}
                      onClick={() => {
                        const next = Math.max(0, Number(line.quantity) - 1);
                        if (next <= 0) setCart(items => items.filter(x => x.product.product.id !== line.product.product.id));
                        else patch(line.product.product.id, { quantity: String(next) });
                      }}
                      className="grid h-10 w-10 place-items-center text-lg font-semibold text-slate-700 hover:bg-slate-100">−</button>
                    <span className="min-w-12 px-2 text-center text-sm font-bold tabular-nums">{line.quantity}</span>
                    <button type="button" aria-label={`Increase ${line.product.product.name} quantity`}
                      onClick={() => patch(line.product.product.id, { quantity: String(Number(line.quantity) + 1) })}
                      className="grid h-10 w-10 place-items-center text-lg font-semibold text-indigo-700 hover:bg-indigo-50">+</button>
                  </div>
                </div>
                <div className="w-24">
                  <Field label="Discount %"><input className={inputCls} type="number" min="0" max="100" step="0.01" value={line.discountPercent} onChange={e => patch(line.product.product.id, { discountPercent: e.target.value })}/></Field>
                </div>
              </div><div className="mt-2 text-right text-sm font-bold tabular-nums">""",
        "add quantity stepper controls",
        flags=re.S,
    )

    # Clear old catalogue terminology and improve the bill empty state.
    source = source.replace(
        'Scan a barcode or add products to begin.',
        'Scan a barcode or search for an item above to start this bill.',
    )

    if source == original:
        print("No changes made.")
        return 0

    backup = TARGET.with_name(TARGET.name + ".scan-first-backup-" + datetime.now().strftime("%Y%m%d-%H%M%S"))
    shutil.copy2(TARGET, backup)
    with TARGET.open("w", encoding="utf-8", newline="\n") as f:
        f.write(source)

    print("POS scan-first redesign applied.")
    print(f"Updated: {TARGET}")
    print(f"Backup:  {backup}")
    print("")
    print("The POS now:")
    print("- hides category chips and the full product catalogue")
    print("- shows search matches only after the cashier types a query")
    print("- keeps barcode/SKU scanning and camera scanning")
    print("- displays only selected items in the bill")
    print("- uses +/- quantity controls and retains discount editing")
    print("- keeps existing customer, GST, shift and payment/checkout logic")
    print("")
    print("Next: run npm run build from frontend/ and test a complete checkout.")
    return 0

if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"PATCH FAILED: {exc}")
        print("POS.tsx was not intentionally changed after the failing match.")
        raise SystemExit(1)




























