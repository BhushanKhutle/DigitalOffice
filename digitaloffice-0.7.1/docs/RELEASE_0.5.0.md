# Release 0.5.0 - Excel import, barcode scanning, GSTR-1 export, stock on quotations

Includes the changes since 0.4.0: stock check on invoices, discount in %, and the new document layout (V6, V7).

## 1. Excel / CSV import (Products and Customers -> "Import Excel", owner/admin)
- Upload .xlsx/.xls/.csv. Columns are matched automatically by heading (e.g. "Item name", "MRP", "GST %", "HSN Code"), and any column can be re-mapped by hand.
- **Download template** gives a ready file with the expected headings.
- Preview of the first 5 rows, then import in batches of 500 (up to 5,000 rows per request).
- Existing records are **skipped**, or **updated** if you tick the option. Products are matched by SKU (or name); customers by GSTIN (or name).
- Products: opening stock becomes an OPENING stock movement; unknown categories are created. Updating an existing product never changes its stock.
- Customers: a 1-digit state code (Excel drops the leading zero, e.g. 7) is read as 07; a GSTIN that doesn't match the state is rejected.
- Per-row error list (with the row number in your file), downloadable as Excel. A bad row never stops the good rows.

## 2. Barcode scanning (invoices, quotations, purchases)
- **USB/Bluetooth scanner:** click the "Scan barcode" box and scan. Each scan adds 1 unit (same product again = qty +1).
- **Phone/laptop camera:** "Camera" button (Chrome/Edge on Android and desktop, recent Safari). **Needs HTTPS** (or localhost); on plain `http://10.x.x.x` browsers block the camera, so use a scanner or HTTPS.
- Looks up the exact barcode first, then SKU (case-insensitive). On invoices, out-of-stock items are refused.

## 3. GSTR-1 export (Reports -> GSTR-1 export)
- Choose the period, review the section summary and details, then **Export Excel**.
- Sheets: **b2b, b2cl, b2cs, cdnr, cdnur, hsn, docs**, plus a Summary, with column headings matching the GST offline utility's Excel template, so your CA can copy them across.
- Rules: B2B = customer has GSTIN; B2CL = inter-state, unregistered, invoice value above Rs 1,00,000 (set in `lib/gstr1.ts`; **verify the current limit**); B2CS = other unregistered sales, by place of supply and rate; credit notes in CDNR/CDNUR; HSN with credit notes subtracted; cancelled invoices excluded.
- **Not included:** e-commerce operators, exports/SEZ, reverse charge, cess, amendments, nil/exempt. **Have your CA verify before filing.** This is not a direct upload JSON.

## 4. Avl. Stock on quotations
Same column as on invoices (stock now / left after this quote), but information only: a quotation can include items you will order in. Stock is enforced when the quotation is converted to an invoice.

## API
| Method | Path | Notes |
|---|---|---|
| POST | `/api/businesses/{id}/products/import` | `{rows:[...], updateExisting}` -> `{created, updated, skipped, errors:[{index, message}]}` |
| POST | `/api/businesses/{id}/customers/import` | same shape |
| GET | `/api/businesses/{id}/products/lookup?code=` | barcode, then SKU; 404 if none |
| GET | `/api/businesses/{id}/reports/gstr1?from&to` | invoice + credit-note lines for the period |

No database changes in this release.

## Tests
`smoke_test.py`: +10 checks (import created/errors/skip/update, barcode and SKU lookup, 404, customer import with state-code fix and GSTIN mismatch, GSTR-1 lines and cancelled exclusion).

## Upgrade
```bash
./scripts/backup.sh
docker compose up -d --build
python scripts/smoke_test.py --base-url http://localhost:8181 --report docs/TEST_REPORT.md
```
