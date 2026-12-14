# UI/UX phase U4 - line items on phones (frontend only)

Status: **code written, NOT built or tested.** No backend, API, database, calculation or print change.

Below 768 px wide, invoice / quotation / purchase lines are shown as cards (Item 1, amount, remove button;
Product, Description; Qty / Rate / Disc % / GST % / Unit / HSN in two columns; Avl. stock where shown).
Desktop keeps the existing table exactly. The SAME inputs, handlers and validation are used in both layouts.
Only one layout is rendered at a time (not hidden with CSS), so `required` fields never block saving.
Number fields open the numeric keypad on phones (`inputMode="decimal"`).

## Files
- Created `frontend/src/lib/useMediaQuery.ts` (`useIsDesktop()` = 768 px and wider)
- Modified `frontend/src/components/LineItemsEditor.tsx` (Quotations, Purchases): card layout on mobile; exports `LineCardField`, `LineCardHeader`
- Modified `frontend/src/pages/app/InvoiceForm.tsx`: same card layout for the invoice lines; Save button spinner

## Browser checklist
1. Desktop: New invoice / quotation / purchase look and work exactly as before (table, Avl. Stock, barcode, totals).
2. Phone (or narrow the window below ~768 px): each line is a card; "+ Add line" adds a card; the X removes one (not on the only line).
3. Phone: pick a product -> description, rate, GST fill in; change qty -> amount on the card and totals update; invoice "Avl. stock" turns red when short and Save is blocked as before.
4. Phone: barcode Add still adds / increments a line.
5. Save an invoice, a quotation and a purchase from the phone layout -> saved, same totals as desktop.
6. Rotate the phone / resize the window while editing: entered values stay.
