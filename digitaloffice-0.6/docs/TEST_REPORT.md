# DigitalOffice API test report

Run: 2026-12-11 12:43:38 against http://localhost:8181

**128 passed, 0 failed**

| Module | Check | Result | Detail |
|---|---|---|---|
| Auth | config endpoint | PASS |  |
| Auth | dev login returns JWT | PASS |  |
| Security | invalid token rejected with 401 | PASS | got 401 |
| Business | user has a business | PASS |  |
| Security | other business is not accessible (404) | PASS | got 404 |
| Layout | save logo + layout settings | PASS |  |
| Layout | SVG logo rejected (400) | PASS | got 400 |
| Layout | non-object settings rejected (400) | PASS | got 400 |
| Customers | create 2 customers | PASS |  |
| Validation | invalid GSTIN rejected (400) | PASS | got 400 |
| Inventory | opening stock = 100 | PASS |  |
| Inventory | adjustment -3 -> 97 | PASS |  |
| Inventory | stock in +3 -> 100 | PASS |  |
| Inventory | movement history has 3 rows | PASS | got 3 |
| Inventory | create category | PASS |  |
| Discount % | 5% of 2000 = 100 discount | PASS |  |
| Discount % | discount % stored on line | PASS |  |
| Discount % | discount over 100% rejected (400) | PASS | got 400 |
| Quotation | intra-state taxable 1900 | PASS |  |
| Quotation | CGST 171 / SGST 171 / IGST 0 | PASS |  |
| Quotation | grand total 2242 | PASS |  |
| Quotation | number format QT/YY-YY/NNNN | PASS | QT/26-27/0003 |
| Quotation | cannot convert before acceptance (400) | PASS | got 400 |
| Quotation | converted invoice total 2242 | PASS |  |
| Discount % | discount % carried to the invoice | PASS |  |
| Integration | invoice reduced stock to 98 | PASS |  |
| Quotation | status CONVERTED and linked | PASS |  |
| Invoice | inter-state IGST 180, total 1180 | PASS |  |
| Invoice | invoice number <= 16 chars | PASS | INV/26-27/0009 |
| Invoice | partial payment -> PARTIAL | PASS |  |
| Invoice | overpayment rejected (400) | PASS | got 400 |
| Invoice | full payment -> PAID | PASS |  |
| Invoice | credit note created | PASS |  |
| Invoice | cancel restores stock (+4) | PASS |  |
| Credit note | test invoice 3 x 1000 + 18% = 3540 | PASS |  |
| Credit note | creditable shows 3 remaining | PASS |  |
| Credit note | partial credit 1 of 3 = 1180 | PASS | got 1180.0 |
| Credit note | duplicate submit returns the same note | PASS | 16 vs 16 |
| Credit note | restock added +1 only once | PASS | stock 95.0 vs 94.0+1 |
| Credit note | invoice PARTIAL, credited 1180, outstanding 2360 | PASS | PARTIAL 1180.0 2360.0 |
| Credit note | over-credit rejected (400) | PASS | got 400 |
| Credit note | cancel blocked after a credit note (400) | PASS | got 400 |
| Credit note | payment: outstanding = 3540 - 1000 - 1180 = 1360 | PASS |  |
| Credit note | payment above credit-adjusted outstanding rejected (400) | PASS | got 400 |
| Credit note | credit remaining (no lines) = 2360 | PASS | got 2360.0 |
| Credit note | invoice FULL, credited = grand total, outstanding 0 | PASS | FULL 3540.0 0 |
| Credit note | no further credit after FULL (409) | PASS | got 409 |
| Credit note | invoice lists its 2 credit notes | PASS | got 2 |
| Stock rule | invoice blocked when stock is zero (400) | PASS | got 400 |
| Stock rule | invoice blocked when qty > stock (400) | PASS | got 400 |
| Stock rule | same product on two lines is added up (400) | PASS | got 400 |
| Stock rule | invoice allowed when qty = stock | PASS |  |
| Stock rule | stock now 0 | PASS |  |
| Stock rule | manual OUT below zero blocked (409) | PASS | got 409 |
| Stock rule | owner override with reason allowed | PASS |  |
| Stock rule | override reason kept in history | PASS |  |
| Purchase | inter-state input IGST 900, total 5900 | PASS |  |
| Integration | purchase added stock (+10) | PASS |  |
| Purchase | duplicate supplier bill rejected (409) | PASS | got 409 |
| Purchase | supplier outstanding 5900 | PASS |  |
| Purchase | supplier payment -> PAID | PASS |  |
| Purchase | latest purchase price updated to 500 | PASS |  |
| Finance | summary includes test sale and expense | PASS |  |
| Finance | delete entry (204) | PASS |  |
| Attendance | future date rejected (400) | PASS | got 400 |
| Attendance | monthly summary counts | PASS |  |
| Salary | gross = 30000 x 29.5/31 = 28548.39 | PASS | got 28548.39 |
| Salary | net = gross - 1000 - 200 | PASS |  |
| Salary | full payment -> PAID | PASS |  |
| Reports | gst-summary responds | PASS |  |
| Reports | receivables responds | PASS |  |
| Reports | payables responds | PASS |  |
| Reports | stock-valuation responds | PASS |  |
| Reports | monthly responds | PASS |  |
| Reports | GST output includes test CGST 171 | PASS |  |
| Reports | GST input includes test IGST 900 | PASS |  |
| Import | products: 2 created, 3 row errors | PASS | got created=2 errors=[{'index': 2, 'message': 'Name is required'}, {'index': 3, 'message': 'HSN/SAC must be 4-8 digits'}, {'index': 4, 'message': 'Duplicate of an earlier row in this file (SKU IMP-A-124338)'}] |
| Import | re-import skips existing | PASS |  |
| Import | update existing price | PASS |  |
| Import | update + set stock: 10 -> 25 via adjustment, price 55 | PASS | stock 25.0, price 55.0 |
| Import | stock change kept in history (ADJUSTMENT +15) | PASS |  |
| Barcode | lookup by barcode | PASS |  |
| Barcode | lookup by SKU (case-insensitive) | PASS |  |
| Barcode | unknown code -> 404 | PASS | got 404 |
| Import | customers: valid rows created, mismatch rejected | PASS | got {'created': 1, 'updated': 0, 'skipped': 1, 'errors': [{'index': 2, 'message': 'GSTIN does not match the state code'}]} |
| GSTR-1 | lines returned with GSTIN and place of supply | PASS |  |
| GSTR-1 | cancelled invoice excluded | PASS |  |
| Reminders | unpaid list includes the unpaid converted invoice | PASS |  |
| Reminders | paid invoice is not listed | PASS |  |
| Reminders | fully credited invoice is not listed | PASS |  |
| Team | demo user is OWNER | PASS |  |
| Team | invite unknown email -> INVITED | PASS |  |
| Team | invite accepted automatically on sign-in | PASS |  |
| Roles | staff role applied | PASS |  |
| Roles | staff cannot view salaries (403) | PASS | got 403 |
| Roles | staff cannot cancel invoices (403) | PASS | got 403 |
| Roles | staff cannot invite members (403) | PASS | got 403 |
| Roles | staff sees employees without salary | PASS |  |
| Roles | staff can create quotations | PASS |  |
| Permissions | staff blocked: /reports/gst-summary (403) | PASS | got 403 |
| Permissions | staff blocked: /reports/receivables (403) | PASS | got 403 |
| Permissions | staff blocked: /reports/payables (403) | PASS | got 403 |
| Permissions | staff blocked: /reports/stock-valuation (403) | PASS | got 403 |
| Permissions | staff blocked: /reports/monthly (403) | PASS | got 403 |
| Permissions | staff blocked: /finance/summary (403) | PASS | got 403 |
| Permissions | staff blocked: /purchases (403) | PASS | got 403 |
| Permissions | staff can still see payment reminders | PASS |  |
| Permissions | staff product list has no cost price | PASS |  |
| Permissions | staff supplier list has no balances | PASS |  |
| Permissions | me: canViewFinancials false | PASS |  |
| Permissions | staff cannot override negative stock (403) | PASS | got 403 |
| Permissions | owner allows staff financials (204) | PASS | got 204 |
| Permissions | staff sees reports after owner allows | PASS | got 200 |
| Permissions | blocked again after owner turns it off (403) | PASS | got 403 |
| Team | owner removes member (204) | PASS | got 204 |
| Files | save spreadsheet to cloud | PASS |  |
| Files | content round-trips unchanged | PASS |  |
| Files | save again creates version 2 | PASS |  |
| Files | version history has 2 entries | PASS |  |
| Files | old version still downloadable | PASS |  |
| Files | rename | PASS |  |
| Files | save PDF | PASS |  |
| Validation | fake PDF rejected (400) | PASS | got 400 |
| Validation | invalid sheet content rejected (400) | PASS | got 400 |
| Files | listing shows files and usage | PASS |  |
| Security | other user cannot read my file (404) | PASS | got 404 |
| Security | other user's list excludes my file | PASS |  |
| Files | delete removes the file | PASS | delete 204, get 404 |
