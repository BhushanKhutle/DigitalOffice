#!/usr/bin/env python3
"""
DigitalOffice.work - end-to-end API test (stdlib only).

Exercises every business module through the REST API and checks the arithmetic
(GST, stock ledger, payments, salary) against hand-calculated expected values.
Creates its own uniquely-named test records in the demo business, so it can be
run repeatedly. Prints a PASS/FAIL report and exits non-zero on any failure.

    python scripts/smoke_test.py --base-url http://localhost:8089
    python scripts/smoke_test.py --base-url http://localhost:8089 --report test-report.md

Requires a DEVELOPMENT stack: APP_ENV=dev and DEV_LOGIN_ENABLED=true (never on a network-exposed instance).

Against a PRODUCTION stack, run only the safety checks (dev login must be refused):

    python scripts/smoke_test.py --base-url https://your-host --expect-prod
"""

import argparse
import calendar
import datetime as dt
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

RESULTS = []  # (module, check, ok, detail)


class Api:
    def __init__(self, base):
        self.base = base.rstrip("/") + "/api"
        self.token = None

    def call(self, method, path, body=None, expect_error=False):
        data = json.dumps(body).encode() if body is not None else None
        headers = {"Accept": "application/json"}
        if data is not None:
            headers["Content-Type"] = "application/json"
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        req = urllib.request.Request(self.base + path, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                raw = r.read()
                return r.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", "replace")
            try:
                payload = json.loads(raw)
            except ValueError:
                payload = raw
            if expect_error:
                return e.code, payload
            raise AssertionError(f"{method} {path} -> HTTP {e.code}: {raw[:300]}") from None


    def raw(self, method, path, body=None, expect_error=False):
        """Binary request (My Files). Returns (status, bytes)."""
        headers = {"Authorization": f"Bearer {self.token}"}
        if body is not None:
            headers["Content-Type"] = "application/octet-stream"
        req = urllib.request.Request(self.base + path, data=body, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            data = e.read()
            if expect_error:
                return e.code, data
            raise AssertionError(f"{method} {path} -> HTTP {e.code}: {data[:300]!r}") from None


def check(module, name, cond, detail=""):
    RESULTS.append((module, name, bool(cond), detail))
    mark = "PASS" if cond else "FAIL"
    print(f"[{mark}] {module}: {name}" + (f"  ({detail})" if detail and not cond else ""))


def approx(a, b, tol=0.01):
    return abs(float(a) - float(b)) <= tol


IST = dt.timezone(dt.timedelta(hours=5, minutes=30))


def run_prod_checks(api):
    """Production instance: demo login must be off and refused."""
    st, cfg = api.call("GET", "/auth/config")
    check("Prod", "config says dev login disabled", st == 200 and cfg.get("devLoginEnabled") is False, f"got {cfg}")
    st, _ = api.call("POST", "/auth/dev-login", {"email": "demo@digitaloffice.work", "name": "x"}, expect_error=True)
    check("Prod", "dev login refused", st in (403, 404), f"got {st}")
    st, body = api.call("GET", "/businesses", expect_error=True)
    check("Prod", "API requires authentication (401)", st == 401, f"got {st}")


def run(api, suffix):
    today = dt.datetime.now(IST).date()  # business dates are Indian dates (server uses Asia/Kolkata)
    T = today.isoformat()

    # ---------------- Auth & business ----------------
    st, cfg = api.call("GET", "/auth/config")
    check("Auth", "config endpoint", st == 200 and "devLoginEnabled" in cfg)
    st, auth = api.call("POST", "/auth/dev-login", {"email": "demo@digitaloffice.work", "name": "Demo User"})
    api.token = auth["token"]
    check("Auth", "dev login returns JWT", bool(api.token))
    tok, api.token = api.token, "invalid.token.value"
    st, _ = api.call("GET", "/auth/me", expect_error=True)
    check("Security", "invalid token rejected with 401", st == 401, f"got {st}")
    api.token = tok
    st, bizs = api.call("GET", "/businesses")
    check("Business", "user has a business", st == 200 and len(bizs) > 0)
    biz = bizs[0]
    bp = f"/businesses/{biz['id']}"
    st, _ = api.call("GET", "/businesses/999999/customers", expect_error=True)
    check("Security", "other business is not accessible (404)", st == 404, f"got {st}")
    home_state = biz["stateCode"]
    other_state = "24" if home_state != "24" else "29"

    # ---------------- Document layout (logo + settings) ----------------
    png_1x1 = ("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk"
               "YPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==")
    layout = json.dumps({"logoPosition": "right", "accentColor": "#0f766e", "terms": "Test terms"})
    st, b2 = api.call("PUT", f"{bp}/document-settings", {"logoDataUrl": png_1x1, "settings": layout})
    check("Layout", "save logo + layout settings", st == 200 and b2.get("logoDataUrl", "").startswith("data:image/png")
          and json.loads(b2["documentSettings"])["logoPosition"] == "right")
    st, _ = api.call("PUT", f"{bp}/document-settings",
                     {"logoDataUrl": "data:image/svg+xml;base64,PHN2Zy8+", "settings": layout}, expect_error=True)
    check("Layout", "SVG logo rejected (400)", st == 400, f"got {st}")
    st, _ = api.call("PUT", f"{bp}/document-settings", {"settings": "[1,2,3]"}, expect_error=True)
    check("Layout", "non-object settings rejected (400)", st == 400, f"got {st}")
    api.call("PUT", f"{bp}/document-settings",
             {"logoDataUrl": biz.get("logoDataUrl"), "settings": biz.get("documentSettings")})  # restore

    # ---------------- Customers ----------------
    _, c_local = api.call("POST", f"{bp}/customers", {"name": f"Test Local {suffix}", "stateCode": home_state, "gstin": ""})
    _, c_other = api.call("POST", f"{bp}/customers", {"name": f"Test Other {suffix}", "stateCode": other_state, "gstin": ""})
    check("Customers", "create 2 customers", c_local.get("id") and c_other.get("id"))
    st, err = api.call("POST", f"{bp}/customers", {"name": "Bad GSTIN", "gstin": "12345"}, expect_error=True)
    check("Validation", "invalid GSTIN rejected (400)", st == 400, f"got {st}")

    # ---------------- Products & stock ----------------
    _, prod = api.call("POST", f"{bp}/products", {
        "name": f"Test Product {suffix}", "sku": f"T-{suffix}", "hsnSac": "8536", "unit": "NOS",
        "salePrice": 1000, "purchasePrice": 600, "taxRate": 18, "lowStockThreshold": 5, "service": False,
        "openingStock": 100})
    pid = prod["id"]

    def stock_of(product_id):
        _, plist = api.call("GET", f"{bp}/products")
        return float(next(p for p in plist if p["product"]["id"] == product_id)["stock"])

    check("Inventory", "opening stock = 100", approx(stock_of(pid), 100))
    api.call("POST", f"{bp}/stock-movements", {"productId": pid, "type": "ADJUSTMENT", "quantity": -3, "note": "damaged"})
    check("Inventory", "adjustment -3 -> 97", approx(stock_of(pid), 97))
    api.call("POST", f"{bp}/stock-movements", {"productId": pid, "type": "IN", "quantity": 3})
    check("Inventory", "stock in +3 -> 100", approx(stock_of(pid), 100))
    _, moves = api.call("GET", f"{bp}/products/{pid}/movements")
    check("Inventory", "movement history has 3 rows", len(moves) == 3, f"got {len(moves)}")
    _, cat = api.call("POST", f"{bp}/product-categories", {"name": f"Cat {suffix}"})
    check("Inventory", "create category", cat.get("id"))

    item = lambda q, price=1000, pct=0, rate=18: {  # noqa: E731  (pct = discount %)
        "productId": pid, "description": "Test item", "hsnSac": "8536", "quantity": q, "unit": "NOS",
        "unitPrice": price, "discountPercent": pct, "taxRate": rate}

    # ---------------- Quotation -> invoice ----------------
    _, qt = api.call("POST", f"{bp}/quotations", {
        "customerId": c_local["id"], "quotationDate": T, "validUntil": T, "items": [item(2, pct=5)]})
    # 2 x 1000 = 2000, 5% discount = 100 -> 1900 taxable; 9% + 9% = 171 + 171; total 2242
    check("Discount %", "5% of 2000 = 100 discount", approx(qt["discountTotal"], 100))
    check("Discount %", "discount % stored on line", approx(qt["items"][0]["discountPercent"], 5))
    st, _ = api.call("POST", f"{bp}/quotations", {"customerId": c_local["id"], "items": [item(1, pct=150)]}, expect_error=True)
    check("Discount %", "discount over 100% rejected (400)", st == 400, f"got {st}")
    check("Quotation", "intra-state taxable 1900", approx(qt["taxableTotal"], 1900))
    check("Quotation", "CGST 171 / SGST 171 / IGST 0",
          approx(qt["cgstTotal"], 171) and approx(qt["sgstTotal"], 171) and approx(qt["igstTotal"], 0))
    check("Quotation", "grand total 2242", approx(qt["grandTotal"], 2242))
    check("Quotation", "number format QT/YY-YY/NNNN", qt["quotationNumber"].startswith("QT/"), qt["quotationNumber"])
    st, _ = api.call("POST", f"{bp}/quotations/{qt['id']}/convert", expect_error=True)
    check("Quotation", "cannot convert before acceptance (400)", st == 400, f"got {st}")
    api.call("POST", f"{bp}/quotations/{qt['id']}/status", {"status": "ACCEPTED"})
    _, conv = api.call("POST", f"{bp}/quotations/{qt['id']}/convert")
    _, inv1 = api.call("GET", f"{bp}/invoices/{conv['invoiceId']}")
    check("Quotation", "converted invoice total 2242", approx(inv1["grandTotal"], 2242))
    check("Discount %", "discount % carried to the invoice", approx(inv1["items"][0]["discountPercent"], 5))
    check("Integration", "invoice reduced stock to 98", approx(stock_of(pid), 98))
    _, qt2 = api.call("GET", f"{bp}/quotations/{qt['id']}")
    check("Quotation", "status CONVERTED and linked", qt2["status"] == "CONVERTED" and qt2["convertedInvoiceId"] == inv1["id"])

    # ---------------- Invoice inter-state, payments, credit note, cancel ----------------
    _, inv2 = api.call("POST", f"{bp}/invoices", {"customerId": c_other["id"], "invoiceDate": T, "items": [item(1)]})
    check("Invoice", "inter-state IGST 180, total 1180",
          approx(inv2["igstTotal"], 180) and approx(inv2["cgstTotal"], 0) and approx(inv2["grandTotal"], 1180))
    check("Invoice", "invoice number <= 16 chars", len(inv2["invoiceNumber"]) <= 16, inv2["invoiceNumber"])
    _, inv2 = api.call("POST", f"{bp}/invoices/{inv2['id']}/payments", {"amount": 500, "mode": "UPI"})
    check("Invoice", "partial payment -> PARTIAL", inv2["paymentStatus"] == "PARTIAL")
    st, _ = api.call("POST", f"{bp}/invoices/{inv2['id']}/payments", {"amount": 5000, "mode": "UPI"}, expect_error=True)
    check("Invoice", "overpayment rejected (400)", st == 400, f"got {st}")
    _, inv2 = api.call("POST", f"{bp}/invoices/{inv2['id']}/payments", {"amount": 680, "mode": "CASH"})
    check("Invoice", "full payment -> PAID", inv2["paymentStatus"] == "PAID")
    _, cn = api.call("POST", f"{bp}/invoices/{inv2['id']}/credit-note")
    check("Invoice", "credit note created", cn["invoiceType"] == "CREDIT_NOTE" and cn["invoiceNumber"].startswith("CN/"))
    _, inv3 = api.call("POST", f"{bp}/invoices", {"customerName": f"Walk-in {suffix}", "invoiceDate": T, "items": [item(4)]})
    s_before = stock_of(pid)
    api.call("POST", f"{bp}/invoices/{inv3['id']}/cancel")
    check("Invoice", "cancel restores stock (+4)", approx(stock_of(pid), s_before + 4))

    # ---------------- P0: partial credit notes ----------------
    _, pc = api.call("POST", f"{bp}/invoices", {"customerId": c_local["id"], "invoiceDate": T, "items": [item(3)]})
    check("Credit note", "test invoice 3 x 1000 + 18% = 3540", approx(pc["grandTotal"], 3540))
    _, cl = api.call("GET", f"{bp}/invoices/{pc['id']}/creditable")
    lid = cl[0]["invoiceItemId"]
    check("Credit note", "creditable shows 3 remaining", approx(cl[0]["remainingQuantity"], 3))
    s_cn = stock_of(pid)
    body1 = {"lines": [{"invoiceItemId": lid, "quantity": 1}], "reason": "1 unit returned",
             "clientRequestId": f"smoke-{suffix}-cn1", "restock": True}
    _, cn1 = api.call("POST", f"{bp}/invoices/{pc['id']}/credit-note", body1)
    check("Credit note", "partial credit 1 of 3 = 1180", approx(cn1["grandTotal"], 1180), f"got {cn1['grandTotal']}")
    _, cn1b = api.call("POST", f"{bp}/invoices/{pc['id']}/credit-note", body1)
    check("Credit note", "duplicate submit returns the same note", cn1b["id"] == cn1["id"], f"{cn1b['id']} vs {cn1['id']}")
    check("Credit note", "restock added +1 only once", approx(stock_of(pid), s_cn + 1), f"stock {stock_of(pid)} vs {s_cn}+1")
    _, pcv = api.call("GET", f"{bp}/invoices/{pc['id']}")
    check("Credit note", "invoice PARTIAL, credited 1180, outstanding 2360",
          pcv["creditStatus"] == "PARTIAL" and approx(pcv["creditedTotal"], 1180) and approx(pcv["outstanding"], 2360),
          f"{pcv['creditStatus']} {pcv['creditedTotal']} {pcv['outstanding']}")
    st, _ = api.call("POST", f"{bp}/invoices/{pc['id']}/credit-note",
                     {"lines": [{"invoiceItemId": lid, "quantity": 3}], "reason": "too much"}, expect_error=True)
    check("Credit note", "over-credit rejected (400)", st == 400, f"got {st}")
    st, _ = api.call("POST", f"{bp}/invoices/{pc['id']}/cancel", expect_error=True)
    check("Credit note", "cancel blocked after a credit note (400)", st == 400, f"got {st}")
    _, pcv = api.call("POST", f"{bp}/invoices/{pc['id']}/payments", {"amount": 1000, "mode": "UPI"})
    check("Credit note", "payment: outstanding = 3540 - 1000 - 1180 = 1360", approx(pcv["outstanding"], 1360))
    st, _ = api.call("POST", f"{bp}/invoices/{pc['id']}/payments", {"amount": 2000, "mode": "UPI"}, expect_error=True)
    check("Credit note", "payment above credit-adjusted outstanding rejected (400)", st == 400, f"got {st}")
    _, cn2 = api.call("POST", f"{bp}/invoices/{pc['id']}/credit-note",
                      {"reason": "rest returned", "clientRequestId": f"smoke-{suffix}-cn2"})
    check("Credit note", "credit remaining (no lines) = 2360", approx(cn2["grandTotal"], 2360), f"got {cn2['grandTotal']}")
    _, pcv = api.call("GET", f"{bp}/invoices/{pc['id']}")
    check("Credit note", "invoice FULL, credited = grand total, outstanding 0",
          pcv["creditStatus"] == "FULL" and approx(pcv["creditedTotal"], 3540) and approx(pcv["outstanding"], 0),
          f"{pcv['creditStatus']} {pcv['creditedTotal']} {pcv['outstanding']}")
    st, _ = api.call("POST", f"{bp}/invoices/{pc['id']}/credit-note", {"reason": "again"}, expect_error=True)
    check("Credit note", "no further credit after FULL (409)", st == 409, f"got {st}")
    _, cns = api.call("GET", f"{bp}/invoices/{pc['id']}/credit-notes")
    check("Credit note", "invoice lists its 2 credit notes", len(cns) == 2, f"got {len(cns)}")

    # ---------------- Stock check on invoices ----------------
    _, zero = api.call("POST", f"{bp}/products", {
        "name": f"Zero Stock {suffix}", "sku": f"Z-{suffix}", "unit": "NOS", "salePrice": 100, "taxRate": 18,
        "service": False})
    zitem = {"productId": zero["id"], "description": "Zero", "quantity": 1, "unitPrice": 100, "taxRate": 18}
    st, err = api.call("POST", f"{bp}/invoices", {"customerName": "X", "items": [zitem]}, expect_error=True)
    check("Stock rule", "invoice blocked when stock is zero (400)",
          st == 400 and "Not enough stock" in str(err), f"got {st}")
    api.call("POST", f"{bp}/stock-movements", {"productId": zero["id"], "type": "IN", "quantity": 2})
    st, err = api.call("POST", f"{bp}/invoices", {"customerName": "X", "items": [dict(zitem, quantity=3)]},
                       expect_error=True)
    check("Stock rule", "invoice blocked when qty > stock (400)", st == 400, f"got {st}")
    st, err = api.call("POST", f"{bp}/invoices", {"customerName": "X",
                                                   "items": [dict(zitem, quantity=1), dict(zitem, quantity=2)]},
                       expect_error=True)
    check("Stock rule", "same product on two lines is added up (400)", st == 400, f"got {st}")
    st, okinv = api.call("POST", f"{bp}/invoices", {"customerName": "X", "items": [dict(zitem, quantity=2)]})
    check("Stock rule", "invoice allowed when qty = stock", st == 200 and okinv.get("id"))
    check("Stock rule", "stock now 0", approx(stock_of(zero["id"]), 0))

    # ---------------- P0: negative stock + owner override ----------------
    st, err = api.call("POST", f"{bp}/stock-movements", {"productId": zero["id"], "type": "OUT", "quantity": 1},
                       expect_error=True)
    check("Stock rule", "manual OUT below zero blocked (409)", st == 409 and "Not enough stock" in str(err), f"got {st}")
    st, _ = api.call("POST", f"{bp}/stock-movements", {"productId": zero["id"], "type": "OUT", "quantity": 1,
                                                        "overrideReason": "Physical count found 1 missing"})
    check("Stock rule", "owner override with reason allowed", st == 200 and approx(stock_of(zero["id"]), -1))
    _, zm = api.call("GET", f"{bp}/products/{zero['id']}/movements")
    check("Stock rule", "override reason kept in history",
          any(m.get("overrideReason") == "Physical count found 1 missing" for m in zm))
    api.call("POST", f"{bp}/stock-movements", {"productId": zero["id"], "type": "IN", "quantity": 1, "note": "test reset"})

    # ---------------- Purchases ----------------
    _, sup = api.call("POST", f"{bp}/suppliers", {"name": f"Test Supplier {suffix}", "stateCode": other_state})
    s_pur = stock_of(pid)  # baseline right before the purchase (credit-note tests above also move stock)
    _, pur = api.call("POST", f"{bp}/purchases", {
        "supplierId": sup["id"], "supplierInvoiceNumber": f"B-{suffix}", "purchaseDate": T,
        "items": [{"productId": pid, "description": "Restock", "quantity": 10, "unitPrice": 500, "discount": 0, "taxRate": 18}]})
    check("Purchase", "inter-state input IGST 900, total 5900",
          approx(pur["igstTotal"], 900) and approx(pur["grandTotal"], 5900))
    s_after = stock_of(pid)
    check("Integration", "purchase added stock (+10)", approx(s_after, s_pur + 10), f"before {s_pur}, after {s_after}")
    st, _ = api.call("POST", f"{bp}/purchases", {
        "supplierId": sup["id"], "supplierInvoiceNumber": f"B-{suffix}", "purchaseDate": T,
        "items": [{"description": "dup", "quantity": 1, "unitPrice": 1, "taxRate": 0}]}, expect_error=True)
    check("Purchase", "duplicate supplier bill rejected (409)", st == 409, f"got {st}")
    _, sups = api.call("GET", f"{bp}/suppliers")
    sv = next(s for s in sups if s["supplier"]["id"] == sup["id"])
    check("Purchase", "supplier outstanding 5900", approx(sv["outstanding"], 5900))
    _, pur = api.call("POST", f"{bp}/purchases/{pur['id']}/payments", {"amount": 5900, "mode": "BANK"})
    check("Purchase", "supplier payment -> PAID", pur["paymentStatus"] == "PAID")
    _, plist = api.call("GET", f"{bp}/products")
    pp = next(p for p in plist if p["product"]["id"] == pid)["product"]["purchasePrice"]
    check("Purchase", "latest purchase price updated to 500", approx(pp, 500))

    # ---------------- Finance ----------------
    _, sale = api.call("POST", f"{bp}/finance/sales", {"saleDate": T, "amount": 1234.5, "paymentMode": "CASH"})
    _, exp = api.call("POST", f"{bp}/finance/expenses", {"expenseDate": T, "amount": 234.5, "paymentMode": "UPI", "category": "Other"})
    _, summ = api.call("GET", f"{bp}/finance/summary?from={T}&to={T}")
    check("Finance", "summary includes test sale and expense",
          float(summ["totalSales"]) >= 1234.5 and float(summ["totalExpenses"]) >= 234.5)
    st, _ = api.call("DELETE", f"{bp}/finance/sales/{sale['id']}")
    api.call("DELETE", f"{bp}/finance/expenses/{exp['id']}")
    check("Finance", "delete entry (204)", st == 204)

    # ---------------- HR: attendance & salary ----------------
    _, emp = api.call("POST", f"{bp}/employees", {
        "employeeCode": f"T{suffix}"[-30:], "name": f"Test Employee {suffix}", "monthlySalary": 30000,
        "joiningDate": "2020-01-01", "active": True})
    entries_today = [{"employeeId": emp["id"], "status": "ABSENT"}]
    api.call("PUT", f"{bp}/attendance", {"date": T, "entries": entries_today})
    absent = 1.0
    yesterday = today - dt.timedelta(days=1)
    if yesterday.month == today.month:
        api.call("PUT", f"{bp}/attendance", {"date": yesterday.isoformat(),
                                               "entries": [{"employeeId": emp["id"], "status": "HALF_DAY"}]})
        absent += 0.5
    st, _ = api.call("PUT", f"{bp}/attendance", {"date": (today + dt.timedelta(days=1)).isoformat(),
                                                   "entries": entries_today}, expect_error=True)
    check("Attendance", "future date rejected (400)", st == 400, f"got {st}")
    month = today.strftime("%Y-%m")
    _, msum = api.call("GET", f"{bp}/attendance/summary?month={month}")
    row = next(r for r in msum["rows"] if r["employeeId"] == emp["id"])
    check("Attendance", "monthly summary counts", row["absent"] == 1 and row["halfDay"] == (1 if absent > 1 else 0))

    _, sal = api.call("POST", f"{bp}/salaries/generate?month={month}")
    rec = next(s for s in sal if s["record"]["employeeId"] == emp["id"])["record"]
    days = calendar.monthrange(today.year, today.month)[1]
    expected = round(30000 * (days - absent) / days, 2)
    check("Salary", f"gross = 30000 x {days - absent}/{days} = {expected}", approx(rec["grossAmount"], expected),
          f"got {rec['grossAmount']}")
    _, rec = api.call("PUT", f"{bp}/salaries/{rec['id']}", {"advances": 1000, "deductions": 200, "notes": "test"})
    check("Salary", "net = gross - 1000 - 200", approx(rec["netAmount"], expected - 1200))
    _, rec = api.call("POST", f"{bp}/salaries/{rec['id']}/payments", {"amount": float(rec["netAmount"]), "mode": "BANK"})
    check("Salary", "full payment -> PAID", rec["status"] == "PAID")
    api.call("PUT", f"{bp}/employees/{emp['id']}", {"name": emp["name"], "monthlySalary": 30000, "active": False})

    # ---------------- Reports ----------------
    for path in ["gst-summary", "receivables", "payables", "stock-valuation", "monthly"]:
        st, data = api.call("GET", f"{bp}/reports/{path}")
        check("Reports", f"{path} responds", st == 200 and data is not None)
    _, g = api.call("GET", f"{bp}/reports/gst-summary?from={T}&to={T}")
    check("Reports", "GST output includes test CGST 171", float(g["output"]["cgst"]) >= 171)
    check("Reports", "GST input includes test IGST 900", float(g["input"]["igst"]) >= 900)

    # ---------------- Excel import, barcode lookup, GSTR-1 ----------------
    imp = {"updateExisting": False, "rows": [
        {"name": f"Imported A {suffix}", "sku": f"IMP-A-{suffix}", "barcode": f"89{suffix}01", "salePrice": 50,
         "taxRate": 18, "openingStock": 10, "category": f"ImpCat {suffix}"},
        {"name": f"Imported B {suffix}", "sku": f"IMP-B-{suffix}", "salePrice": 75, "taxRate": 5},
        {"name": "", "salePrice": 10, "taxRate": 18},                                   # error: no name
        {"name": f"Bad HSN {suffix}", "hsnSac": "12", "salePrice": 10, "taxRate": 18},  # error: HSN
        {"name": f"Imported A dup {suffix}", "sku": f"IMP-A-{suffix}", "salePrice": 1, "taxRate": 0},  # dup in file
    ]}
    _, ir = api.call("POST", f"{bp}/products/import", imp)
    check("Import", "products: 2 created, 3 row errors", ir["created"] == 2 and len(ir["errors"]) == 3,
          f"got created={ir['created']} errors={ir['errors']}")
    _, ir2 = api.call("POST", f"{bp}/products/import", {"updateExisting": False, "rows": imp["rows"][:2]})
    check("Import", "re-import skips existing", ir2["skipped"] == 2 and ir2["created"] == 0)
    _, ir3 = api.call("POST", f"{bp}/products/import", {"updateExisting": True, "rows": [
        {"name": f"Imported B {suffix}", "sku": f"IMP-B-{suffix}", "salePrice": 80, "taxRate": 5}]})
    check("Import", "update existing price", ir3["updated"] == 1)
    _, ir4 = api.call("POST", f"{bp}/products/import", {"updateExisting": True, "setStock": True, "rows": [
        {"name": f"Imported A {suffix}", "sku": f"IMP-A-{suffix}", "salePrice": 55, "taxRate": 18, "openingStock": 25}]})
    _, plist = api.call("GET", f"{bp}/products")
    pa = next(p for p in plist if p["product"]["sku"] == f"IMP-A-{suffix}")
    check("Import", "update + set stock: 10 -> 25 via adjustment, price 55",
          ir4["updated"] == 1 and approx(pa["stock"], 25) and approx(pa["product"]["salePrice"], 55),
          f"stock {pa['stock']}, price {pa['product']['salePrice']}")
    _, mv = api.call("GET", f"{bp}/products/{pa['product']['id']}/movements")
    check("Import", "stock change kept in history (ADJUSTMENT +15)",
          any(m["movementType"] == "ADJUSTMENT" and approx(m["quantity"], 15) for m in mv))
    st, found = api.call("GET", f"{bp}/products/lookup?code=89{suffix}01")
    check("Barcode", "lookup by barcode", st == 200 and found["product"]["sku"] == f"IMP-A-{suffix}" and approx(found["stock"], 25))
    st, found = api.call("GET", f"{bp}/products/lookup?code=imp-b-{suffix}")
    check("Barcode", "lookup by SKU (case-insensitive)", st == 200 and approx(found["product"]["salePrice"], 80))
    st, _ = api.call("GET", f"{bp}/products/lookup?code=NOPE-{suffix}", expect_error=True)
    check("Barcode", "unknown code -> 404", st == 404, f"got {st}")
    _, cr = api.call("POST", f"{bp}/customers/import", {"updateExisting": False, "rows": [
        {"name": f"Imp Cust {suffix}", "gstin": "27ABCDE1234F1Z5", "stateCode": "27", "phone": "9820000000"},
        {"name": f"Imp Cust 2 {suffix}", "stateCode": "7"},          # "7" -> "07" (Excel drops leading zero)
        {"name": f"Bad {suffix}", "gstin": "27ABCDE1234F1Z5", "stateCode": "24"},  # GSTIN/state mismatch
    ]})
    check("Import", "customers: valid rows created, mismatch rejected",
          cr["created"] + cr["skipped"] == 2 and len(cr["errors"]) == 1, f"got {cr}")
    _, g1 = api.call("GET", f"{bp}/reports/gstr1?from={T}&to={T}")
    check("GSTR-1", "lines returned with GSTIN and place of supply",
          len(g1["lines"]) > 0 and all("pos" in l and "customerGstin" in l for l in g1["lines"]))
    check("GSTR-1", "cancelled invoice excluded", all(l["invoiceId"] != inv3["id"] for l in g1["lines"]))

    # ---------------- Payment reminders ----------------
    _, unpaid = api.call("GET", f"{bp}/reports/unpaid-invoices")
    check("Reminders", "unpaid list includes the unpaid converted invoice",
          any(u["id"] == inv1["id"] for u in unpaid))
    check("Reminders", "paid invoice is not listed", all(u["id"] != inv2["id"] for u in unpaid))
    check("Reminders", "fully credited invoice is not listed", all(u["id"] != pc["id"] for u in unpaid))

    # ---------------- Team & roles ----------------
    _, me = api.call("GET", f"{bp}/members/me")
    check("Team", "demo user is OWNER", me["role"] == "OWNER")
    staff_email = f"staff{suffix}@test.local"
    _, res = api.call("POST", f"{bp}/members/invite", {"email": staff_email, "role": "STAFF"})
    check("Team", "invite unknown email -> INVITED", res["status"] == "INVITED")
    owner_token = api.token
    _, sauth = api.call("POST", "/auth/dev-login", {"email": staff_email, "name": "Test Staff"})
    api.token = sauth["token"]
    _, sbiz = api.call("GET", "/businesses")
    check("Team", "invite accepted automatically on sign-in", any(b["id"] == biz["id"] for b in sbiz))
    _, sme = api.call("GET", f"{bp}/members/me")
    check("Roles", "staff role applied", sme["role"] == "STAFF")
    st, _ = api.call("GET", f"{bp}/salaries?month={month}", expect_error=True)
    check("Roles", "staff cannot view salaries (403)", st == 403, f"got {st}")
    st, _ = api.call("POST", f"{bp}/invoices/{inv1['id']}/cancel", expect_error=True)
    check("Roles", "staff cannot cancel invoices (403)", st == 403, f"got {st}")
    st, _ = api.call("POST", f"{bp}/members/invite", {"email": f"x{suffix}@test.local", "role": "STAFF"}, expect_error=True)
    check("Roles", "staff cannot invite members (403)", st == 403, f"got {st}")
    _, emps = api.call("GET", f"{bp}/employees")
    check("Roles", "staff sees employees without salary", all("monthlySalary" not in e for e in emps))
    st, sq = api.call("POST", f"{bp}/quotations", {"customerId": c_local["id"], "items": [item(1)]})
    check("Roles", "staff can create quotations", st == 200 and sq.get("id"))

    # P0: financial data hidden from staff by default (enforced by the backend)
    for path in [f"{bp}/reports/gst-summary", f"{bp}/reports/receivables", f"{bp}/reports/payables",
                 f"{bp}/reports/stock-valuation", f"{bp}/reports/monthly", f"{bp}/finance/summary?from={T}&to={T}",
                 f"{bp}/purchases"]:
        st, _ = api.call("GET", path, expect_error=True)
        check("Permissions", f"staff blocked: {path.split(bp)[1].split('?')[0]} (403)", st == 403, f"got {st}")
    st, _ = api.call("GET", f"{bp}/reports/unpaid-invoices")
    check("Permissions", "staff can still see payment reminders", st == 200)
    _, splist = api.call("GET", f"{bp}/products")
    check("Permissions", "staff product list has no cost price", all(p["product"].get("purchasePrice") is None for p in splist))
    _, ssups = api.call("GET", f"{bp}/suppliers")
    check("Permissions", "staff supplier list has no balances",
          all(s.get("outstanding") is None and s.get("totalPurchases") is None for s in ssups))
    check("Permissions", "me: canViewFinancials false", sme.get("canViewFinancials") is False)
    st, _ = api.call("POST", f"{bp}/stock-movements", {"productId": zero["id"], "type": "OUT", "quantity": 5,
                                                        "overrideReason": "staff tries override"}, expect_error=True)
    check("Permissions", "staff cannot override negative stock (403)", st == 403, f"got {st}")
    staff_token = api.token
    api.token = owner_token
    st, _ = api.call("PUT", f"{bp}/members/staff-financials", {"allowed": True})
    check("Permissions", "owner allows staff financials (204)", st == 204, f"got {st}")
    api.token = staff_token
    st, _ = api.call("GET", f"{bp}/reports/gst-summary", expect_error=True)
    check("Permissions", "staff sees reports after owner allows", st == 200, f"got {st}")
    api.token = owner_token
    api.call("PUT", f"{bp}/members/staff-financials", {"allowed": False})
    api.token = staff_token
    st, _ = api.call("GET", f"{bp}/reports/gst-summary", expect_error=True)
    check("Permissions", "blocked again after owner turns it off (403)", st == 403, f"got {st}")
    api.token = owner_token
    _, team = api.call("GET", f"{bp}/members")
    sm = next(m for m in team["members"] if m["email"] == staff_email)
    st, _ = api.call("DELETE", f"{bp}/members/{sm['id']}")
    check("Team", "owner removes member (204)", st == 204, f"got {st}")

    # ---------------- My Files (cloud documents) ----------------
    sheet = json.dumps({"id": "wb", "name": "t", "sheetOrder": ["s1"],
                        "sheets": {"s1": {"id": "s1", "name": "Sheet1", "cellData": {"0": {"0": {"v": "hello"}}}}}}).encode()
    q = urllib.parse.quote(f"Test sheet {suffix}")
    st, body = api.raw("POST", f"/documents?title={q}&type=SHEET", sheet)
    doc = json.loads(body)
    check("Files", "save spreadsheet to cloud", st == 200 and doc["version"] == 1 and doc["docType"] == "SHEET")
    st, body = api.raw("GET", f"/documents/{doc['id']}/content")
    check("Files", "content round-trips unchanged", body == sheet)
    st, body = api.raw("PUT", f"/documents/{doc['id']}/content", sheet.replace(b"hello", b"world"))
    check("Files", "save again creates version 2", json.loads(body)["version"] == 2)
    _, vers = api.call("GET", f"/documents/{doc['id']}/versions")
    check("Files", "version history has 2 entries", len(vers) == 2)
    _, v1 = api.raw("GET", f"/documents/{doc['id']}/versions/1/content")
    check("Files", "old version still downloadable", b"hello" in v1)
    _, ren = api.call("PATCH", f"/documents/{doc['id']}", {"title": f"Renamed {suffix}"})
    check("Files", "rename", ren["title"] == f"Renamed {suffix}")
    pdf = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
    st, body = api.raw("POST", f"/documents?title=p{suffix}&type=PDF", pdf)
    pdoc = json.loads(body)
    check("Files", "save PDF", st == 200 and pdoc["docType"] == "PDF")
    st, _ = api.raw("POST", f"/documents?title=bad&type=PDF", b"not a pdf", expect_error=True)
    check("Validation", "fake PDF rejected (400)", st == 400, f"got {st}")
    st, _ = api.raw("POST", f"/documents?title=bad&type=SHEET", b"{broken json", expect_error=True)
    check("Validation", "invalid sheet content rejected (400)", st == 400, f"got {st}")
    _, listing = api.call("GET", "/documents")
    check("Files", "listing shows files and usage",
          any(f["id"] == doc["id"] for f in listing["files"]) and listing["usedBytes"] > 0)
    # another user must not see or read this file
    owner_token = api.token
    _, other = api.call("POST", "/auth/dev-login", {"email": f"other{suffix}@test.local", "name": "Other"})
    api.token = other["token"]
    st, _ = api.raw("GET", f"/documents/{doc['id']}/content", expect_error=True)
    check("Security", "other user cannot read my file (404)", st == 404, f"got {st}")
    _, olist = api.call("GET", "/documents")
    check("Security", "other user's list excludes my file", all(f["id"] != doc["id"] for f in olist["files"]))
    api.token = owner_token
    st, _ = api.call("DELETE", f"/documents/{doc['id']}")
    api.call("DELETE", f"/documents/{pdoc['id']}")
    st2, _ = api.raw("GET", f"/documents/{doc['id']}/content", expect_error=True)
    check("Files", "delete removes the file", st == 204 and st2 == 404, f"delete {st}, get {st2}")


def link_token(api, email, path):
    """DEV only: read the newest email to `email` from the backend's dev outbox and return the ?token= value."""
    _, mails = api.call("GET", "/auth/dev/outbox?to=" + urllib.parse.quote(email))
    for m in mails:
        text = m.get("text", "")
        i = text.find(path + "?token=")
        if i >= 0:
            return text[i + len(path) + 7:].split()[0]
    return None


def run_ledger(base_url, suffix):
    """Customer ledger / statement (V10)."""
    a = Api(base_url)
    _, demo = a.call("POST", "/auth/dev-login", {"email": "demo@digitaloffice.work", "name": "Demo User"})
    a.token = demo["token"]
    _, bizs = a.call("GET", "/businesses")
    bp = f"/businesses/{bizs[0]['id']}"
    T = dt.datetime.now(IST).date().isoformat()
    _, cust = a.call("POST", f"{bp}/customers", {"name": f"Ledger Cust {suffix}", "stateCode": bizs[0]["stateCode"]})
    _, prod = a.call("POST", f"{bp}/products", {"name": f"Ledger Prod {suffix}", "unit": "NOS", "salePrice": 1000,
                                                 "taxRate": 18, "service": False, "openingStock": 50})
    item = lambda q: {"productId": prod["id"], "description": "x", "quantity": q, "unitPrice": 1000, "taxRate": 18}  # noqa: E731
    _, i1 = a.call("POST", f"{bp}/invoices", {"customerId": cust["id"], "invoiceDate": T, "items": [item(10)]})   # 11800
    _, i2 = a.call("POST", f"{bp}/invoices", {"customerId": cust["id"], "invoiceDate": T, "items": [item(1)]})    # 1180
    _, i3 = a.call("POST", f"{bp}/invoices", {"customerId": cust["id"], "invoiceDate": T, "items": [item(2)]})    # 2360
    a.call("POST", f"{bp}/invoices/{i3['id']}/cancel")
    a.call("POST", f"{bp}/invoices/{i1['id']}/payments", {"amount": 5000, "mode": "UPI", "reference": "R1"})
    _, cl = a.call("GET", f"{bp}/invoices/{i1['id']}/creditable")
    a.call("POST", f"{bp}/invoices/{i1['id']}/credit-note",
           {"lines": [{"invoiceItemId": cl[0]["invoiceItemId"], "quantity": 1}], "reason": "return", "clientRequestId": f"ledger-{suffix}"})

    st, led = a.call("GET", f"{bp}/customers/{cust['id']}/ledger")
    check("Ledger", "statement responds", st == 200 and led.get("customer", {}).get("id") == cust["id"])
    types = [l["type"] for l in led["lines"]]
    check("Ledger", "2 invoices + 1 credit note + 1 payment (cancelled invoice excluded)",
          types.count("INVOICE") == 2 and types.count("CREDIT_NOTE") == 1 and types.count("PAYMENT") == 1, f"{types}")
    check("Ledger", "billed 12980, received+credited 6180, closing 6800",
          approx(led["totalDebit"], 12980) and approx(led["totalCredit"], 6180) and approx(led["closing"], 6800),
          f"{led['totalDebit']} {led['totalCredit']} {led['closing']}")
    check("Ledger", "closing = outstanding on open invoices", approx(led["closing"], led["outstanding"]), f"{led['closing']} vs {led['outstanding']}")
    check("Ledger", "last running balance = closing", approx(led["lines"][-1]["balance"], led["closing"]))
    tomorrow = (dt.datetime.now(IST).date() + dt.timedelta(days=1)).isoformat()
    _, later = a.call("GET", f"{bp}/customers/{cust['id']}/ledger?from={tomorrow}&to={tomorrow}")
    check("Ledger", "period after the activity: everything in opening balance, no lines",
          approx(later["opening"], 6800) and len(later["lines"]) == 0 and approx(later["closing"], 6800))
    st, _ = a.call("GET", f"{bp}/customers/{cust['id']}/ledger?from={T}&to=2020-01-01", expect_error=True)
    check("Ledger", "from after to rejected (400)", st == 400, f"got {st}")
    _, bals = a.call("GET", f"{bp}/customers/balances")
    b = next((x for x in bals if x["customerId"] == cust["id"]), None)
    check("Ledger", "customer list balance 6800", b is not None and approx(b["balance"], 6800), f"{b}")
    st, _ = a.call("GET", f"/businesses/999999/customers/{cust['id']}/ledger", expect_error=True)
    check("Security", "other business cannot read the ledger (404)", st == 404, f"got {st}")


def run_reversal(base_url, suffix):
    """P1.1: reverse wrongly recorded payments (invoice, supplier, salary)."""
    a = Api(base_url)
    _, demo = a.call("POST", "/auth/dev-login", {"email": "demo@digitaloffice.work", "name": "Demo User"})
    a.token = demo["token"]
    _, bizs = a.call("GET", "/businesses")
    bp = f"/businesses/{bizs[0]['id']}"
    T = dt.datetime.now(IST).date().isoformat()
    _, cust = a.call("POST", f"{bp}/customers", {"name": f"Rev Cust {suffix}", "stateCode": bizs[0]["stateCode"]})
    _, inv = a.call("POST", f"{bp}/invoices", {"customerId": cust["id"], "invoiceDate": T,
                    "items": [{"description": "Service", "quantity": 1, "unitPrice": 1000, "taxRate": 18}]})   # 1180
    a.call("POST", f"{bp}/invoices/{inv['id']}/payments", {"amount": 1180, "mode": "UPI", "reference": "WRONG"})
    _, pays = a.call("GET", f"{bp}/invoices/{inv['id']}/payments")
    check("Reversal", "invoice payments listed", len(pays) == 1 and pays[0].get("reversedAt") is None)
    pid = pays[0]["id"]
    st, _ = a.call("POST", f"{bp}/invoices/{inv['id']}/payments/{pid}/reverse", {"reason": "x"}, expect_error=True)
    check("Reversal", "reason shorter than 5 characters rejected (400)", st == 400, f"got {st}")
    st, inv2 = a.call("POST", f"{bp}/invoices/{inv['id']}/payments/{pid}/reverse", {"reason": "entered on wrong invoice"})
    check("Reversal", "invoice payment reversed: Unpaid, paid 0, outstanding 1180",
          st == 200 and inv2["paymentStatus"] == "UNPAID" and approx(inv2["amountPaid"], 0) and approx(inv2["outstanding"], 1180),
          f"{inv2.get('paymentStatus')} {inv2.get('amountPaid')}")
    st, _ = a.call("POST", f"{bp}/invoices/{inv['id']}/payments/{pid}/reverse", {"reason": "entered on wrong invoice"}, expect_error=True)
    check("Reversal", "second reversal of the same payment rejected (409)", st == 409, f"got {st}")
    _, pays = a.call("GET", f"{bp}/invoices/{inv['id']}/payments")
    check("Reversal", "reversed payment kept in history with reason",
          pays[0].get("reversedAt") and pays[0].get("reversalReason") == "entered on wrong invoice")
    _, led = a.call("GET", f"{bp}/customers/{cust['id']}/ledger")
    check("Reversal", "ledger ignores the reversed payment (closing 1180)",
          approx(led["closing"], 1180) and all(l["type"] != "PAYMENT" for l in led["lines"]), f"{led['closing']}")
    _, unpaid = a.call("GET", f"{bp}/reports/unpaid-invoices")
    check("Reversal", "invoice back in payment reminders", any(u["id"] == inv["id"] for u in unpaid))
    st, _ = a.call("POST", f"{bp}/invoices/{inv['id']}/cancel")
    check("Reversal", "invoice can be cancelled again after the reversal", st == 200)
    st, _ = a.call("POST", f"{bp}/invoices/999999/payments/{pid}/reverse", {"reason": "not mine at all"}, expect_error=True)
    check("Reversal", "payment of another invoice -> 404", st == 404, f"got {st}")

    # staff may not reverse
    staff_email = f"revstaff{suffix}@test.local"
    a.call("POST", f"{bp}/members/invite", {"email": staff_email, "role": "STAFF"})
    s = Api(base_url)
    _, sa = s.call("POST", "/auth/dev-login", {"email": staff_email, "name": "Rev Staff"})
    s.token = sa["token"]
    _, inv3 = a.call("POST", f"{bp}/invoices", {"customerId": cust["id"], "invoiceDate": T,
                     "items": [{"description": "Service", "quantity": 1, "unitPrice": 100, "taxRate": 0}]})
    a.call("POST", f"{bp}/invoices/{inv3['id']}/payments", {"amount": 50, "mode": "CASH"})
    _, p3 = a.call("GET", f"{bp}/invoices/{inv3['id']}/payments")
    st, _ = s.call("POST", f"{bp}/invoices/{inv3['id']}/payments/{p3[0]['id']}/reverse", {"reason": "staff tries it"}, expect_error=True)
    check("Reversal", "staff cannot reverse payments (403)", st == 403, f"got {st}")
    _, team = a.call("GET", f"{bp}/members")
    sm = next((m for m in team["members"] if m.get("email") == staff_email), None)
    if sm:
        a.call("DELETE", f"{bp}/members/{sm['id']}")

    # supplier payment
    _, sup = a.call("POST", f"{bp}/suppliers", {"name": f"Rev Supplier {suffix}"})
    _, pur = a.call("POST", f"{bp}/purchases", {"supplierId": sup["id"], "purchaseDate": T,
                    "items": [{"description": "Stationery", "quantity": 1, "unitPrice": 500, "taxRate": 0}]})
    a.call("POST", f"{bp}/purchases/{pur['id']}/payments", {"amount": 500, "mode": "BANK"})
    _, pp = a.call("GET", f"{bp}/purchases/{pur['id']}/payments")
    st, pur2 = a.call("POST", f"{bp}/purchases/{pur['id']}/payments/{pp[0]['id']}/reverse", {"reason": "paid from wrong account"})
    check("Reversal", "supplier payment reversed: purchase Unpaid again",
          st == 200 and pur2["paymentStatus"] == "UNPAID" and approx(pur2["amountPaid"], 0), f"{pur2.get('paymentStatus')}")
    _, sups = a.call("GET", f"{bp}/suppliers")
    sv = next(x for x in sups if x["supplier"]["id"] == sup["id"])
    check("Reversal", "supplier outstanding back to 500", approx(sv["outstanding"], 500), f"{sv['outstanding']}")

    # salary payment
    _, emp = a.call("POST", f"{bp}/employees", {"employeeCode": f"R{suffix}"[-30:], "name": f"Rev Emp {suffix}",
                    "monthlySalary": 10000, "joiningDate": "2020-01-01", "active": True})
    month = dt.datetime.now(IST).strftime("%Y-%m")
    _, sal = a.call("POST", f"{bp}/salaries/generate?month={month}")
    rec = next(x for x in sal if x["record"]["employeeId"] == emp["id"])["record"]
    a.call("POST", f"{bp}/salaries/{rec['id']}/payments", {"amount": 1000, "mode": "CASH"})
    _, sp = a.call("GET", f"{bp}/salaries/{rec['id']}/payments")
    st, rec2 = a.call("POST", f"{bp}/salaries/{rec['id']}/payments/{sp[0]['id']}/reverse", {"reason": "advance, not salary"})
    check("Reversal", "salary payment reversed: record Unpaid, paid 0",
          st == 200 and rec2["status"] == "UNPAID" and approx(rec2["amountPaid"], 0), f"{rec2.get('status')}")
    a.call("PUT", f"{bp}/employees/{emp['id']}", {"name": emp["name"], "monthlySalary": 10000, "active": False})


def run_auth(base_url, suffix):
    """Password sign-in, sign-up, email verification, reset, lockout, staff accounts (dev stack)."""
    a = Api(base_url)
    email = f"owner{suffix}@test.local"
    pw = f"Mango-Tree-{suffix}"

    # ---- sign-up ----
    st, err = a.call("POST", "/auth/register", {"email": email, "password": "short", "name": "Owner"}, expect_error=True)
    check("Auth/password", "weak password rejected (400)", st == 400, f"got {st}")
    st, reg = a.call("POST", "/auth/register", {"email": email.upper(), "password": pw, "name": "Test Owner"})
    check("Auth/password", "register returns a session", st == 200 and reg.get("token"))
    check("Auth/password", "new account: email NOT verified, user ID = email (lower-case)",
          reg["user"].get("emailVerified") is False and reg["user"].get("loginId") == email, f"{reg['user']}")
    st, _ = a.call("POST", "/auth/register", {"email": email, "password": pw, "name": "Again"}, expect_error=True)
    check("Auth/password", "duplicate sign-up rejected (409)", st == 409, f"got {st}")

    # ---- sign-in ----
    st, lg = a.call("POST", "/auth/login", {"loginId": f"  {email.upper()} ", "password": pw})
    check("Auth/password", "sign in with user ID + password (case-insensitive)", st == 200 and lg.get("token"))
    st, e1 = a.call("POST", "/auth/login", {"loginId": email, "password": "Wrong-password-1"}, expect_error=True)
    st2, e2 = a.call("POST", "/auth/login", {"loginId": f"nobody{suffix}@test.local", "password": "Wrong-password-1"}, expect_error=True)
    check("Auth/password", "wrong password and unknown user give the same 401 message",
          st == 401 and st2 == 401 and e1.get("message") == e2.get("message"), f"{st} {st2} {e1} {e2}")

    # ---- email verification (link read from the dev outbox: no SMTP on the dev server) ----
    a.token = lg["token"]
    tok = link_token(a, email, "/verify-email")
    check("Auth/verify", "verification email produced (dev outbox)", bool(tok))
    if tok:
        st, v = a.call("POST", "/auth/verify-email", {"token": tok})
        check("Auth/verify", "verification link accepted", st == 200 and v.get("status") == "VERIFIED")
        st, _ = a.call("POST", "/auth/verify-email", {"token": tok}, expect_error=True)
        check("Auth/verify", "link works only once (400)", st == 400, f"got {st}")
    _, me = a.call("GET", "/auth/me")
    check("Auth/verify", "user now verified", me.get("emailVerified") is True)
    st, _ = a.call("POST", "/auth/verify-email", {"token": "not-a-real-token"}, expect_error=True)
    check("Auth/verify", "invalid link rejected (400)", st == 400, f"got {st}")

    # ---- change password ends other sessions ----
    old_token = a.token
    st, ch = a.call("POST", "/auth/change-password", {"currentPassword": pw, "newPassword": pw + "-new"})
    check("Auth/password", "change password returns a new session", st == 200 and ch.get("token"))
    a.token = old_token
    st, _ = a.call("GET", "/auth/me", expect_error=True)
    check("Auth/password", "old session rejected after password change (401)", st == 401, f"got {st}")
    pw = pw + "-new"
    a.token = ch["token"]

    # ---- forgot / reset password ----
    a.token = None
    st, _ = a.call("POST", "/auth/forgot-password", {"email": email})
    st2, _ = a.call("POST", "/auth/forgot-password", {"email": f"nobody{suffix}@test.local"})
    check("Auth/reset", "forgot password: same 204 for known and unknown emails", st == 204 and st2 == 204, f"{st} {st2}")
    rt = link_token(a, email, "/reset-password")
    check("Auth/reset", "reset email produced (dev outbox)", bool(rt))
    if rt:
        st, _ = a.call("POST", "/auth/reset-password", {"token": rt, "password": "short"}, expect_error=True)
        check("Auth/reset", "reset with weak password rejected (400)", st == 400, f"got {st}")
        st, _ = a.call("POST", "/auth/reset-password", {"token": rt, "password": f"River-Stone-{suffix}"})
        check("Auth/reset", "same link still works after the weak attempt (204)", st == 204, f"got {st}")
        st, _ = a.call("POST", "/auth/reset-password", {"token": rt, "password": f"Other-Stone-{suffix}"}, expect_error=True)
        check("Auth/reset", "reset link works only once (400)", st == 400, f"got {st}")
        pw = f"River-Stone-{suffix}"
        st, _ = a.call("POST", "/auth/login", {"loginId": email, "password": pw})
        check("Auth/reset", "sign in with the new password", st == 200)

    # ---- lockout after 5 wrong passwords ----
    codes = [a.call("POST", "/auth/login", {"loginId": email, "password": f"bad-{i}-password"}, expect_error=True)[0] for i in range(5)]
    st, lk = a.call("POST", "/auth/login", {"loginId": email, "password": pw}, expect_error=True)
    check("Auth/lockout", "locked after 5 wrong passwords, even with the right one (429)",
          codes == [401] * 5 and st == 429, f"{codes} then {st}")

    # ---- owner creates a staff sign-in; must change password; owner resets ----
    _, demo = a.call("POST", "/auth/dev-login", {"email": "demo@digitaloffice.work", "name": "Demo User"})
    a.token = demo["token"]
    _, bizs = a.call("GET", "/businesses")
    bp = f"/businesses/{bizs[0]['id']}"
    sid = f"staff.{suffix}"
    st, acc = a.call("POST", f"{bp}/members/accounts", {"loginId": sid, "name": "Staff Member", "role": "STAFF"})
    check("Auth/staff", "owner creates staff sign-in (temporary password returned once)",
          st == 200 and acc.get("loginId") == sid and len(acc.get("temporaryPassword", "")) == 12, f"{acc}")
    st, _ = a.call("POST", f"{bp}/members/accounts", {"loginId": sid, "name": "Dup", "role": "STAFF"}, expect_error=True)
    check("Auth/staff", "duplicate user ID rejected (409)", st == 409, f"got {st}")
    owner_token = a.token
    a.token = None
    _, sl = a.call("POST", "/auth/login", {"loginId": sid, "password": acc["temporaryPassword"]})
    check("Auth/staff", "temporary password signs in with mustChangePassword", sl["user"].get("mustChangePassword") is True)
    a.token = sl["token"]
    st, err = a.call("GET", "/businesses", expect_error=True)
    check("Auth/staff", "API blocked until the password is changed (403)", st == 403 and "PASSWORD_CHANGE_REQUIRED" in str(err), f"got {st}")
    st, ch = a.call("POST", "/auth/change-password", {"currentPassword": acc["temporaryPassword"], "newPassword": f"Blue-Kettle-{suffix}"})
    a.token = ch["token"]
    st, sb = a.call("GET", "/businesses")
    check("Auth/staff", "after changing the password the staff member sees the business",
          st == 200 and any(b["id"] == bizs[0]["id"] for b in sb))
    a.token = owner_token
    _, team = a.call("GET", f"{bp}/members")
    sm = next(m for m in team["members"] if m.get("loginId") == sid)
    st, rs = a.call("POST", f"{bp}/members/{sm['id']}/reset-password")
    check("Auth/staff", "owner resets staff password", st == 200 and rs.get("temporaryPassword"))
    a.token = ch["token"]
    st, _ = a.call("GET", "/auth/me", expect_error=True)
    check("Auth/staff", "staff session ended by the reset (401)", st == 401, f"got {st}")
    a.token = owner_token
    _, team = a.call("GET", f"{bp}/members")
    self_registered = next((m for m in team["members"] if m.get("email") == "demo@digitaloffice.work"), None)
    if self_registered:
        st, _ = a.call("POST", f"{bp}/members/{self_registered['id']}/reset-password", expect_error=True)
        check("Auth/staff", "cannot reset your own / a self-managed account here (400/403)", st in (400, 403), f"got {st}")
    a.call("DELETE", f"{bp}/members/{sm['id']}")

    # ---- invites need a verified email ----
    inv_email = f"invitee{suffix}@test.local"
    a.call("POST", f"{bp}/members/invite", {"email": inv_email, "role": "STAFF"})
    b = Api(base_url)
    _, r2 = b.call("POST", "/auth/register", {"email": inv_email, "password": f"Green-Leaf-{suffix}", "name": "Invitee"})
    b.token = r2["token"]
    _, before = b.call("GET", "/businesses")
    check("Auth/invites", "unverified sign-up does NOT join the inviting business",
          all(x["id"] != bizs[0]["id"] for x in before))
    vt = link_token(b, inv_email, "/verify-email")
    _, v = b.call("POST", "/auth/verify-email", {"token": vt})
    _, after = b.call("GET", "/businesses")
    check("Auth/invites", "after verifying the email the invite is accepted",
          any(x["id"] == bizs[0]["id"] for x in after) and v.get("joinedBusinesses") == 1, f"{v}")
    a.token = owner_token
    _, team = a.call("GET", f"{bp}/members")
    im = next((m for m in team["members"] if m.get("email") == inv_email), None)
    if im:
        a.call("DELETE", f"{bp}/members/{im['id']}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="http://localhost:8081")
    ap.add_argument("--report", help="Write a Markdown test report to this file")
    ap.add_argument("--expect-prod", action="store_true", help="Only check that a production instance refuses dev login")
    args = ap.parse_args()
    suffix = time.strftime("%H%M%S")
    started = dt.datetime.now()
    try:
        if args.expect_prod:
            run_prod_checks(Api(args.base_url))
        else:
            run(Api(args.base_url), suffix)
            run_auth(args.base_url, suffix)
            run_ledger(args.base_url, suffix)
            run_reversal(args.base_url, suffix)
    except AssertionError as e:
        check("Runner", "unexpected API error", False, str(e))
    except urllib.error.URLError as e:
        check("Runner", "backend reachable", False, str(e.reason))

    passed = sum(1 for r in RESULTS if r[2])
    failed = len(RESULTS) - passed
    print(f"\n{passed} passed, {failed} failed")
    if args.report:
        with open(args.report, "w", encoding="utf-8") as f:
            f.write(f"# DigitalOffice API test report\n\nRun: {started:%Y-%m-%d %H:%M:%S} against {args.base_url}\n\n")
            f.write(f"**{passed} passed, {failed} failed**\n\n| Module | Check | Result | Detail |\n|---|---|---|---|\n")
            for m, n, ok, d in RESULTS:
                f.write(f"| {m} | {n} | {'PASS' if ok else 'FAIL'} | {d} |\n")
        print(f"Report written to {args.report}")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
