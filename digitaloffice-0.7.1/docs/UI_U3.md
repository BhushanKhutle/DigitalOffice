# UI/UX phase U3 - apply the new components to the pages (frontend only)

Status: **code written, NOT built or tested.** No backend, API, database, calculation or print change.
Every API call, request body and permission check is the same as before; only what is shown changed.

## Files (all under `frontend/src/pages/app/`)
| File | Change |
|---|---|
| `Dashboard.tsx` | StatCards with icons; each card links to its page (Invoiced -> Invoices, Outstanding -> Reminders, Sales -> Sales & Expenses, Low stock -> Products); loading placeholders; "N unpaid" / "All collected" hint; quick actions with icons; empty states for recent files and low stock |
| `Invoices.tsx` | Loading rows instead of a "No invoices yet" flash; empty state with "New invoice"; readable status (Paid / Part paid / Unpaid / Cancelled); invoice number is a real link; sticky header; "no match" row spans the table |
| `Quotations.tsx` | Same pattern; status filter shows readable names |
| `Purchases.tsx` | Same pattern |
| `Customers.tsx` | Loading rows, empty state, success toast on add/edit, labelled Edit buttons |
| `Suppliers.tsx` | Loading rows, empty state, success toast instead of the permanent green box |
| `Products.tsx` | Loading rows, empty state with "Add product"; **owner stock override and "new category" use an in-app dialog** (reason must be 5+ characters, the button stays disabled until then); toasts for save / stock recorded; Save button spinner |
| `InvoiceView.tsx` | **Cancel invoice uses an in-app confirm dialog**; Save payment shows a spinner and a toast; readable status badges; loading indicator |
| `PurchaseView.tsx` | **Cancel purchase and its owner override use in-app dialogs**; payment spinner + toast; readable status |
| `Finance.tsx` | **Delete entry uses an in-app confirm dialog**; toasts for add / delete |
| `Team.tsx` | **Remove member uses an in-app confirm dialog**; role/toggle/revoke results as toasts (invite result stays on the page because it explains what happens next) |

Not changed: forms' fields and validation, line-item editor (U4), print layout, Reports, HR pages, editors.

## Browser checklist (Ctrl+F5 first)
1. Dashboard: 4 cards with icons (3 for staff); clicking a card opens its page; quick-action tiles have icons.
2. Invoices / Quotations / Purchases / Customers / Suppliers / Products: grey placeholder rows for a moment, then data (no "No ... yet" flash). Search with nonsense text -> "No ... match".
3. Invoice list: status shows "Paid", "Part paid", "Unpaid", "Cancelled" (not PAID/PARTIAL).
4. Invoice view: Record payment -> spinner on the button, then a green message bottom-right that disappears after ~4 s.
5. Invoice view (unpaid, no credit): Cancel invoice -> in-app dialog with "Keep invoice" / "Cancel invoice"; Escape or Keep closes it with nothing changed.
6. Products: stock OUT below zero as owner -> in-app dialog; "Allow negative stock" disabled until 5 characters; reason appears in history.
7. Products: "+" next to Category -> in-app dialog to name the category.
8. Sales & Expenses: Delete -> in-app dialog.
9. Team: Remove member -> in-app dialog; toggle staff financials -> toast.
10. Smoke test: 128/128 (API untouched).
