#!/usr/bin/env python3
"""
DigitalOffice - Real-life sample data loader (DEVELOPMENT / TEST ONLY).

Append-only and repeatable seeder for a Demo Traders-style business.
Creates/extends:
  - 500 products across existing catalogue categories
  - 200 customers, 40 suppliers, 30 employees (targets include existing rows)
  - 100 purchase bills with stock inward and supplier payments
  - 500 tax invoices with realistic item lines and mixed payment statuses
  - 150 operating expenses over the last six months

Existing records are preserved. Re-runs identify seed records by stable SKU,
supplier invoice number, invoice notes marker, employee code/name, or expense
marker. Payments are brought up to a deterministic target balance, not blindly
re-added. No POS shifts/checkouts are generated.

Requires DEV_LOGIN_ENABLED=true. Use only on a disposable development/test DB.
GSTIN/HSN/tax values are illustrative test data, not tax advice.

Examples:
  python3 scripts/seed_sample_data_realistic.py --dry-run
  python3 scripts/seed_sample_data_realistic.py
  python3 scripts/seed_sample_data_realistic.py --seed 42
  python3 scripts/seed_sample_data_realistic.py --base-url http://localhost:3009
"""

import argparse
import datetime as dt
from decimal import Decimal, ROUND_HALF_UP
import json
import random
import string
import sys
import time
import urllib.error
import urllib.request

DEMO_EMAIL = "demo@digitaloffice.work"
TARGET_PRODUCTS = 500
TARGET_CUSTOMERS = 200
TARGET_SUPPLIERS = 40
TARGET_EMPLOYEES = 30
PURCHASE_COUNT = 100
INVOICE_COUNT = 500
EXPENSE_COUNT = 150

CATALOGUE = [
    ("ELE", "Electrical", "8536", 18, "NOS", (40, 650), False, [
        "Switch 6A", "Switch 16A", "Socket 6A", "Socket 16A", "MCB 16A SP",
        "MCB 32A DP", "Modular Plate 4M", "Modular Plate 8M", "Fan Regulator", "Doorbell Ding-Dong"]),
    ("LIT", "Lighting", "8539", 12, "NOS", (60, 1200), False, [
        "LED Bulb 5W", "LED Bulb 12W", "LED Bulb 15W", "LED Tube 20W", "LED Batten 36W",
        "LED Panel 12W Round", "LED Panel 18W Square", "Emergency Light", "Street Light 30W", "Rope Light 5m"]),
    ("WIR", "Wires and Cables", "8544", 18, "ROLL", (450, 6500), False, [
        "Copper Wire 0.75mm (90m)", "Copper Wire 1mm (90m)", "Copper Wire 2.5mm (90m)", "Copper Wire 4mm (90m)",
        "Copper Wire 6mm (90m)", "LAN Cable Cat6 (305m)", "Coaxial Cable RG6 (90m)", "Flexible Cable 3-Core (90m)",
        "Speaker Wire (30m)", "Telephone Wire 2-Pair (90m)"]),
    ("FAN", "Fans and Cooling", "8414", 18, "NOS", (900, 7500), False, [
        "Table Fan 400mm", "Pedestal Fan 400mm", "Wall Fan 400mm", "Exhaust Fan 150mm", "Exhaust Fan 250mm",
        "Ceiling Fan 900mm", "Ceiling Fan 1400mm", "BLDC Ceiling Fan 1200mm", "Air Cooler 50L", "Tower Fan"]),
    ("PLB", "Plumbing", "3917", 18, "NOS", (15, 1400), False, [
        "PVC Pipe 1/2in (3m)", "PVC Pipe 1in (3m)", "CPVC Pipe 3/4in (3m)", "PVC Elbow 1/2in", "PVC Tee 1in",
        "Ball Valve 1/2in", "Bib Cock Brass", "Pillar Cock Brass", "Health Faucet Set", "Overhead Shower 6in"]),
    ("HTL", "Hand Tools", "8205", 18, "NOS", (80, 750), False, [
        "Screwdriver Set 6pc", "Combination Plier 8in", "Claw Hammer 500g", "Adjustable Wrench 10in",
        "Measuring Tape 5m", "Hacksaw Frame 12in", "Utility Knife", "Allen Key Set 9pc", "Spirit Level 12in",
        "Wire Stripper"]),
    ("PWT", "Power Tools", "8467", 18, "NOS", (350, 9500), False, [
        "Drill Machine 13mm", "Angle Grinder 4in", "Cordless Drill 12V", "Jigsaw 650W", "Heat Gun 2000W",
        "Air Blower 600W", "Impact Driver 18V", "Rotary Hammer 26mm", "Glue Gun 40W", "Soldering Iron 60W"]),
    ("PNT", "Paints", "3209", 18, "LTR", (90, 2400), False, [
        "Interior Emulsion White 1L", "Interior Emulsion White 4L", "Exterior Emulsion 4L", "Enamel Black 1L",
        "Wall Primer 1L", "Wood Varnish 1L", "Metal Primer 1L", "Wood Polish 1L", "Waterproof Coat 1L",
        "Texture Paint 1L"]),
    ("STN", "Stationery", "4820", 12, "NOS", (20, 420), False, [
        "A4 Copier Paper (500 sheets)", "Notebook 200 Pages", "Ball Pen Blue (Box of 10)", "Gel Pen Black (Box of 10)",
        "Stapler No.10", "Staple Pins No.10 (Box)", "Box File", "Highlighter Set 5 Colours",
        "Whiteboard Marker (Pack of 4)", "Sticky Notes 3x3"]),
    ("GRC", "Grocery", "1006", 5, "KG", (40, 320), False, [
        "Basmati Rice", "Sona Masoori Rice", "Toor Dal", "Moong Dal", "Chana Dal",
        "Sugar", "Wheat Atta", "Besan", "Poha", "Rava"]),
    ("PCR", "Personal Care", "3401", 18, "NOS", (25, 350), False, [
        "Bath Soap 100g", "Shampoo 180ml", "Toothpaste 150g", "Toothbrush Medium", "Hand Wash 200ml",
        "Face Wash 100g", "Hair Oil 200ml", "Body Lotion 200ml", "Deodorant 150ml", "Shaving Cream 70g"]),
    ("MOB", "Mobile Accessories", "8504", 18, "NOS", (99, 1999), False, [
        "USB-C Charger 20W", "Fast Charger 33W", "USB-C Cable 1m", "Lightning Cable 1m", "Power Bank 10000mAh",
        "Power Bank 20000mAh", "Wired Earphones", "Bluetooth Earbuds", "Phone Back Cover", "Tempered Glass"]),
    ("SRV", "Services", "9987", 18, "JOB", (150, 2500), True, [
        "Installation Charges", "Repair Service", "Annual Maintenance Visit", "Site Inspection",
        "Wiring Labour (per point)"]),
]

STATES = [
    ("27", "Maharashtra"), ("07", "Delhi"), ("29", "Karnataka"),
    ("24", "Gujarat"), ("33", "Tamil Nadu"), ("36", "Telangana"),
    ("19", "West Bengal"), ("09", "Uttar Pradesh"), ("08", "Rajasthan"),
    ("32", "Kerala"), ("30", "Goa"), ("03", "Punjab"),
]
FIRST = ["Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Sai", "Reyansh", "Ayaan",
         "Ishaan", "Krishna", "Ananya", "Diya", "Aadhya", "Ira", "Saanvi", "Myra",
         "Priya", "Neha", "Pooja", "Sneha", "Rahul", "Amit", "Rohan", "Karan"]
LAST = ["Sharma", "Patel", "Deshmukh", "Iyer", "Reddy", "Nair", "Gupta", "Joshi",
        "Kulkarni", "Khan", "Mehta", "Singh", "Pawar", "Rao", "Verma", "Shah",
        "Chavan", "More", "Jadhav", "Mishra"]
BUSINESS_SUFFIX = ["Traders", "Enterprises", "Electricals", "Distributors", "Hardware",
                   "Retail", "Wholesalers", "Stores", "Solutions", "Agency"]
SUPPLIER_PREFIX = ["National", "Metro", "Prime", "Apex", "Shree", "Om", "United",
                   "Western", "Reliable", "Classic", "Universal", "Modern"]
SUPPLIER_SUFFIX = ["Distributors", "Wholesale", "Supply Co", "Industries", "Agency",
                   "Trading Co", "Stockist", "Enterprises"]
DESIGNATIONS = [
    ("Store Manager", 32000), ("Accountant", 28000), ("Sales Executive", 19000),
    ("Cashier", 17000), ("Warehouse Associate", 16000), ("Delivery Executive", 15000),
    ("Customer Support", 18000), ("Inventory Assistant", 17500),
]

EXPENSE_CATEGORIES = [
    ("Rent", 12000, 25000), ("Salaries", 15000, 85000),
    ("Utilities", 1200, 6500), ("Transport", 500, 5000),
    ("Maintenance", 500, 6000), ("Marketing", 1000, 12000),
    ("Internet", 700, 1800), ("Packaging", 300, 3500),
    ("Office Supplies", 250, 2500), ("Professional Fees", 1000, 8000),
]

MODES = ["CASH", "UPI", "CARD", "BANK", "CHEQUE"]


class Api:
    def __init__(self, base_url):
        self.base = base_url.rstrip("/") + "/api"
        self.token = None

    def call(self, method, path, body=None):
        data = json.dumps(body, separators=(",", ":")).encode("utf-8") if body is not None else None
        headers = {"Accept": "application/json"}
        if data is not None:
            headers["Content-Type"] = "application/json"
        if self.token:
            headers["Authorization"] = "Bearer " + self.token
        for attempt in range(5):
            req = urllib.request.Request(self.base + path, data=data, method=method, headers=headers)
            try:
                with urllib.request.urlopen(req, timeout=60) as response:
                    raw = response.read()
                    if not raw:
                        return None
                    try:
                        return json.loads(raw.decode("utf-8"))
                    except ValueError:
                        return raw.decode("utf-8", errors="replace")
            except urllib.error.HTTPError as exc:
                if exc.code in (429, 502, 503, 504) and attempt < 4:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                detail = exc.read().decode("utf-8", errors="replace")
                raise RuntimeError("{} {} -> HTTP {}: {}".format(method, path, exc.code, detail)) from None
            except urllib.error.URLError as exc:
                raise RuntimeError("Cannot reach {}: {}. Is backend running?".format(self.base, exc.reason)) from None
        raise RuntimeError("{} {} failed after retries".format(method, path))


def as_list(value, label):
    if isinstance(value, list):
        return value
    if isinstance(value, dict):
        for key in ("data", "items", "content", "results"):
            if isinstance(value.get(key), list):
                return value[key]
    raise RuntimeError("Unexpected {} response shape: {}".format(label, type(value).__name__))


def unwrap(row, key):
    return row.get(key, {}) if isinstance(row, dict) and isinstance(row.get(key), dict) else row


def money(value):
    return Decimal(str(value or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def slug(value):
    return "".join(ch.lower() for ch in value if ch.isalnum())[:18]


def make_gstin(rng, state):
    letters = string.ascii_uppercase
    pan = "".join(rng.choice(letters) for _ in range(3)) + rng.choice("CPFH")
    pan += rng.choice(letters) + str(rng.randint(1000, 9999)) + rng.choice(letters)
    return "{}{}1Z{}".format(state, pan, rng.choice(string.digits + letters))


def build_products(rng):
    rows = []
    for code, category, hsn, rate, unit, price_range, service, names in CATALOGUE:
        for index, name in enumerate(names, 1):
            price = round(rng.uniform(*price_range) / 5) * 5
            rows.append({
                "categoryCode": code, "categoryName": category, "name": name,
                "sku": "{}-{:03d}".format(code, index),
                "barcode": None if service else "890{}".format(rng.randint(10**9, 10**10 - 1)),
                "hsnSac": hsn, "unit": unit, "salePrice": float(money(price)),
                "purchasePrice": 0.0 if service else float(money(price * rng.uniform(.62, .82))),
                "taxRate": float(rate), "lowStockThreshold": 0.0 if service else float(rng.choice([5, 10, 15, 20])),
                "service": service, "active": True, "openingStock": None if service else 0,
            })
    # Extend the catalogue to exactly 500 stable SKUs. Variant names are explicit
    # so they remain readable/searchable in the UI and deterministic on re-runs.
    templates = [r for r in rows if not r["service"]]
    extra_index = 1
    while len(rows) < TARGET_PRODUCTS:
        template = templates[(extra_index * 7) % len(templates)]
        item = dict(template)
        item["sku"] = "RL-{}-{:04d}".format(template["categoryCode"], extra_index)
        item["name"] = "{} - Variant {:03d}".format(template["name"], extra_index)
        item["barcode"] = "891{}".format(rng.randint(10**9, 10**10 - 1))
        base = Decimal(str(template["salePrice"]))
        factor = Decimal(str(rng.choice(["0.90", "0.95", "1.05", "1.10", "1.15"])))
        item["salePrice"] = float(money(base * factor))
        item["purchasePrice"] = float(money(Decimal(str(item["salePrice"])) * Decimal("0.72")))
        rows.append(item)
        extra_index += 1
    return rows[:TARGET_PRODUCTS]


def build_customers(rng):
    # Preserve the original sample seed's names so those 15 rows are reused, not duplicated.
    originals = [
        ("Sharma Traders", "27", "14 Dadar TT Circle, Mumbai 400014", True),
        ("Gupta Electricals", "07", "88 Lajpat Nagar II, New Delhi 110024", True),
        ("Reddy Constructions", "36", "Plot 22, Madhapur, Hyderabad 500081", True),
        ("Iyer & Sons Hardware", "33", "45 Usman Road, T Nagar, Chennai 600017", True),
        ("Banerjee Enterprises", "19", "12 Park Street, Kolkata 700016", True),
        ("Patel Home Needs", "24", "3 Ashram Road, Ahmedabad 380009", True),
        ("Kumar Building Supplies", "29", "100 Feet Road, Indiranagar, Bengaluru 560038", True),
        ("Singh Auto Works", "03", "GT Road, Ludhiana 141001", True),
        ("Joshi Kirana Stores", "27", "Shop 5, FC Road, Pune 411004", False),
        ("Mehta Office Solutions", "27", "Unit 301, BKC, Mumbai 400051", True),
        ("Nair Interiors", "32", "MG Road, Ernakulam, Kochi 682016", True),
        ("Verma Medical Store", "09", "Hazratganj, Lucknow 226001", False),
        ("Desai Furniture Mart", "30", "18th June Road, Panaji 403001", True),
        ("Agarwal Wholesale", "08", "Johari Bazaar, Jaipur 302003", True),
        ("Walk-in Customer", "27", "", False),
    ]
    rows = []
    for i, (name, state, address, has_gstin) in enumerate(originals, 1):
        rows.append({
            "name": name, "gstin": make_gstin(rng, state) if has_gstin else None,
            "stateCode": state, "billingAddress": address or None,
            "phone": None if name.startswith("Walk-in") else "+91 9{}".format(rng.randint(100000000, 999999999)),
            "email": None if name.startswith("Walk-in") else "legacy{:02d}@seed-demo.example".format(i),
        })
    while len(rows) < TARGET_CUSTOMERS:
        i = len(rows) + 1
        first, last = rng.choice(FIRST), rng.choice(LAST)
        state, city = rng.choice(STATES)
        name = "{} {} {}".format(first, last, rng.choice(BUSINESS_SUFFIX))
        rows.append({
            "name": "{} {:03d}".format(name, i),
            "gstin": make_gstin(rng, state) if i % 5 else None,
            "stateCode": state,
            "billingAddress": "{} Market Road, {} {}".format(rng.randint(1, 250), city, rng.randint(100001, 899999)),
            "phone": "+91 9{}".format(rng.randint(100000000, 999999999)),
            "email": "customer{:03d}@seed-demo.example".format(i),
        })
    return rows[:TARGET_CUSTOMERS]


def build_suppliers(rng):
    originals = [
        ("Havells Distributors Mumbai", "27", "Lamington Road, Mumbai 400007"),
        ("Polycab Wires Agency", "24", "GIDC Estate, Vadodara 390010"),
        ("Crompton Fans Depot", "27", "Bhiwandi Warehouse Zone, Thane 421302"),
        ("Asian Paints Stockist", "27", "Kurla West, Mumbai 400070"),
        ("Bosch Tools Wholesale", "29", "Peenya Industrial Area, Bengaluru 560058"),
        ("Supreme Pipes Trading", "27", "MIDC Taloja, Navi Mumbai 410208"),
        ("Classmate Stationery Supply", "36", "Begum Bazar, Hyderabad 500012"),
        ("Delhi FMCG Wholesalers", "07", "Khari Baoli, Delhi 110006"),
    ]
    rows = []
    for name, state, address in originals:
        rows.append({
            "name": name, "gstin": make_gstin(rng, state), "stateCode": state,
            "address": address, "phone": "+91 9{}".format(rng.randint(100000000, 999999999)),
            "email": "orders@{}.example".format(slug(name)),
        })
    while len(rows) < TARGET_SUPPLIERS:
        i = len(rows) + 1
        state, city = rng.choice(STATES)
        name = "{} {} {:02d}".format(rng.choice(SUPPLIER_PREFIX), rng.choice(SUPPLIER_SUFFIX), i)
        rows.append({
            "name": name, "gstin": make_gstin(rng, state), "stateCode": state,
            "address": "{} Industrial Estate, {} {}".format(rng.randint(1, 80), city, rng.randint(100001, 899999)),
            "phone": "+91 9{}".format(rng.randint(100000000, 999999999)),
            "email": "supplier{:02d}@seed-demo.example".format(i),
        })
    return rows[:TARGET_SUPPLIERS]


def build_employees(rng):
    originals = [
        ("E001", "Ramesh Patil", "Store Manager", 32000),
        ("E002", "Sunita Kamble", "Accountant", 28000),
        ("E003", "Imran Shaikh", "Sales Executive", 18000),
        ("E004", "Pooja Nair", "Sales Executive", 18000),
        ("E005", "Ganesh More", "Electrician", 22000),
        ("E006", "Arjun Yadav", "Delivery Staff", 15000),
        ("E007", "Lakshmi Iyer", "Billing Clerk", 16000),
        ("E008", "Sanjay Gupta", "Warehouse Helper", 13000),
        ("E009", "Neha Joshi", "Customer Support", 17000),
        ("E010", "Faizal Khan", "Plumber", 21000),
    ]
    rows = [{
        "employeeCode": code, "name": name, "designation": designation, "monthlySalary": salary,
        "phone": "+91 9{}".format(rng.randint(100000000, 999999999)),
        "email": "{}@demotraders.example".format(name.split()[0].lower()),
        "joiningDate": "2024-01-01", "active": True,
    } for code, name, designation, salary in originals]
    while len(rows) < TARGET_EMPLOYEES:
        i = len(rows) + 1
        first, last = rng.choice(FIRST), rng.choice(LAST)
        designation, salary = rng.choice(DESIGNATIONS)
        rows.append({
            "employeeCode": "E{:03d}".format(i), "name": "{} {}".format(first, last),
            "designation": designation, "monthlySalary": salary + rng.randrange(0, 6) * 500,
            "phone": "+91 9{}".format(rng.randint(100000000, 999999999)),
            "email": "employee{:03d}@seed-demo.example".format(i),
            "joiningDate": (dt.date.today() - dt.timedelta(days=rng.randint(60, 1800))).isoformat(),
            "active": True,
        })
    return rows[:TARGET_EMPLOYEES]

def create_if_missing(api, path, body, keys, key_fn):
    key = key_fn(body)
    if key in keys:
        return False
    api.call("POST", path, body)
    keys.add(key)
    return True


def save_progress(label, current, total):
    if current % 25 == 0 or current == total:
        print("  {}: {}/{}".format(label, current, total), flush=True)


def main():
    parser = argparse.ArgumentParser(description="Append realistic Demo Traders test data.")
    parser.add_argument("--base-url", default="http://localhost:8181")
    parser.add_argument("--email", default=DEMO_EMAIL)
    parser.add_argument("--business-id", type=int)
    parser.add_argument("--seed", type=int, default=20261217)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--no-purchases", action="store_true")
    parser.add_argument("--no-invoices", action="store_true")
    parser.add_argument("--no-expenses", action="store_true")
    parser.add_argument("--products", type=int, default=TARGET_PRODUCTS)
    parser.add_argument("--customers", type=int, default=TARGET_CUSTOMERS)
    parser.add_argument("--suppliers", type=int, default=TARGET_SUPPLIERS)
    parser.add_argument("--employees", type=int, default=TARGET_EMPLOYEES)
    parser.add_argument("--purchases", type=int, default=PURCHASE_COUNT)
    parser.add_argument("--invoices", type=int, default=INVOICE_COUNT)
    parser.add_argument("--expenses", type=int, default=EXPENSE_COUNT)
    args = parser.parse_args()

    for field in ("products", "customers", "suppliers", "employees", "purchases", "invoices", "expenses"):
        if getattr(args, field) < 0:
            parser.error("--{} cannot be negative".format(field))

    rng = random.Random(args.seed)
    products = build_products(rng)[:args.products]
    customers = build_customers(rng)[:args.customers]
    suppliers = build_suppliers(rng)[:args.suppliers]
    employees = build_employees(rng)[:args.employees]
    purchases_count = 0 if args.no_purchases else args.purchases
    invoices_count = 0 if args.no_invoices else args.invoices
    expenses_count = 0 if args.no_expenses else args.expenses

    print("Planned dataset (targets include existing matching records):")
    print("  Products: {}, customers: {}, suppliers: {}, employees: {}".format(
        len(products), len(customers), len(suppliers), len(employees)))
    print("  Purchase bills: {}, tax invoices: {}, expenses: {}".format(
        purchases_count, invoices_count, expenses_count))
    print("  Invoice line items: approximately {}".format(invoices_count * 3))
    if args.dry_run:
        print("Dry run complete. No authentication or API requests were made.")
        return 0

    api = Api(args.base_url)
    auth = api.call("POST", "/auth/dev-login", {"email": args.email, "name": "Demo User"})
    token = auth.get("token") or auth.get("accessToken") or auth.get("access_token")
    if not token:
        raise RuntimeError("Dev-login response did not contain a token.")
    api.token = token
    print("Signed in as {}".format(args.email))

    businesses = as_list(api.call("GET", "/businesses"), "businesses")
    if args.business_id is not None:
        business = next((b for b in businesses if int(b.get("id", -1)) == args.business_id), None)
        if business is None:
            raise RuntimeError("Business id {} is not available to this user.".format(args.business_id))
    else:
        if not businesses:
            raise RuntimeError("No business found for this user.")
        business = businesses[0]
    business_id = business["id"]
    bp = "/businesses/{}".format(business_id)
    print("Target business: {} (id {})".format(business.get("name", "Business"), business_id))

    # Product categories
    category_ids = {}
    category_rows = as_list(api.call("GET", bp + "/product-categories"), "product categories")
    for row in category_rows:
        category_ids[row["name"].strip().lower()] = row["id"]
    for _, category, _, _, _, _, _, _ in CATALOGUE:
        key = category.lower()
        if key not in category_ids:
            created = api.call("POST", bp + "/product-categories", {"name": category})
            category_ids[key] = created["id"]
    print("Product categories available: {}".format(len(category_ids)))

    # Customers
    existing_customers = as_list(api.call("GET", bp + "/customers"), "customers")
    customer_names = {c.get("name", "").strip().lower() for c in existing_customers}
    added = 0
    for row in customers:
        added += int(create_if_missing(api, bp + "/customers", row, customer_names,
                                       lambda x: x["name"].strip().lower()))
    print("Customers: {} new; {} existing".format(added, len(customers) - added))

    # Products
    product_views = as_list(api.call("GET", bp + "/products"), "products")
    product_by_sku = {}
    for view in product_views:
        p = unwrap(view, "product")
        if p.get("sku"):
            product_by_sku[p["sku"].strip().upper()] = p
    failed_products = 0
    for i, row in enumerate(products, 1):
        sku = row["sku"].upper()
        if sku not in product_by_sku:
            payload = dict(row)
            payload.pop("categoryCode", None)
            category_id = category_ids.get(row["categoryName"].lower())
            payload.pop("categoryName", None)
            if category_id is not None:
                payload["categoryId"] = category_id
            try:
                created = api.call("POST", bp + "/products", payload)
                p = unwrap(created, "product")
                if p.get("id") is None:
                    p = created
                if p.get("id") is not None:
                    product_by_sku[sku] = p
            except RuntimeError as exc:
                failed_products += 1
                print("  Product {} failed: {}".format(sku, exc), file=sys.stderr)
        save_progress("Products", i, len(products))
        time.sleep(0.015)
    # Refresh authoritative product IDs and fields
    product_views = as_list(api.call("GET", bp + "/products"), "products")
    product_by_sku = {}
    for view in product_views:
        p = unwrap(view, "product")
        if p.get("sku") and p.get("id") is not None:
            product_by_sku[p["sku"].strip().upper()] = p
    planned_skus = {row["sku"].strip().upper() for row in products}
    product_rows = [p for sku, p in product_by_sku.items() if sku in planned_skus and not p.get("service")]
    if failed_products:
        print("WARNING: {} product(s) failed; continuing with products confirmed by API.".format(failed_products))

    # Suppliers
    supplier_views = as_list(api.call("GET", bp + "/suppliers"), "suppliers")
    supplier_by_name = {}
    for view in supplier_views:
        s = unwrap(view, "supplier")
        supplier_by_name[s.get("name", "").strip().lower()] = s
    added_suppliers = 0
    for row in suppliers:
        key = row["name"].lower()
        if key not in supplier_by_name:
            created = api.call("POST", bp + "/suppliers", row)
            s = unwrap(created, "supplier")
            if s.get("id") is None:
                s = created
            supplier_by_name[key] = s
            added_suppliers += 1
        time.sleep(0.01)
    print("Suppliers: {} new; {} existing".format(added_suppliers, len(suppliers) - added_suppliers))

    # Employees
    employee_rows = as_list(api.call("GET", bp + "/employees"), "employees")
    employee_codes = {(e.get("employeeCode") or "").upper() for e in employee_rows}
    employee_names = {e.get("name", "").strip().lower() for e in employee_rows}
    added_employees = 0
    for row in employees:
        if row["employeeCode"].upper() in employee_codes or row["name"].lower() in employee_names:
            continue
        api.call("POST", bp + "/employees", row)
        employee_codes.add(row["employeeCode"].upper())
        employee_names.add(row["name"].lower())
        added_employees += 1
    print("Employees: {} new; {} existing".format(added_employees, len(employees) - added_employees))

    # Purchases first: they increase stock. Stable supplier bill number prevents duplicates.
    purchase_by_number = {}
    if purchases_count:
        purchase_summaries = as_list(api.call("GET", bp + "/purchases"), "purchases")
        purchase_by_number = {
            (p.get("supplierInvoiceNumber") or "").strip().lower(): p
            for p in purchase_summaries if p.get("supplierInvoiceNumber")
        }
        supplier_list = [s for s in supplier_by_name.values() if s.get("id") is not None]
        if not supplier_list or not product_rows:
            raise RuntimeError("Purchases require at least one supplier and one stocked product.")
        today = dt.date.today()
        for i in range(1, purchases_count + 1):
            bill_no = "RL-PO-{:04d}".format(i)
            existing = purchase_by_number.get(bill_no.lower())
            if existing:
                purchase = api.call("GET", bp + "/purchases/{}".format(existing["id"]))
            else:
                supplier = supplier_list[(i - 1) % len(supplier_list)]
                chosen = [product_rows[((i - 1) * 5 + j) % len(product_rows)] for j in range(5)]
                items = []
                for p in chosen:
                    qty = rng.randint(15, 35)
                    cost = money(p.get("purchasePrice") or Decimal(str(p.get("salePrice") or 100)) * Decimal("0.70"))
                    items.append({
                        "productId": p["id"], "description": p.get("name", "Sample product"),
                        "hsnSac": p.get("hsnSac"), "quantity": qty, "unit": p.get("unit") or "NOS",
                        "unitPrice": float(cost), "discount": 0, "taxRate": float(p.get("taxRate") or 0),
                        "discountPercent": 0,
                    })
                purchase_date = today - dt.timedelta(days=180 - (i % 90))
                purchase = api.call("POST", bp + "/purchases", {
                    "supplierId": supplier["id"], "supplierInvoiceNumber": bill_no,
                    "purchaseDate": purchase_date.isoformat(),
                    "notes": "REAL-LIFE-SEED purchase {}".format(i), "items": items,
                })
                purchase_by_number[bill_no.lower()] = {"id": purchase["id"]}
            # Move supplier payment to target: unpaid / partial / paid.
            grand = money(purchase.get("grandTotal"))
            current_paid = money(purchase.get("amountPaid"))
            ratio = [Decimal("0.40"), Decimal("0.75"), Decimal("1.00")][i % 3]
            target_paid = (grand * ratio).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            delta = target_paid - current_paid
            if delta > Decimal("0.01"):
                pay_date = min(today, today - dt.timedelta(days=max(0, 180 - (i % 90) - 5)))
                api.call("POST", bp + "/purchases/{}/payments".format(purchase["id"]), {
                    "amount": float(delta), "paidOn": pay_date.isoformat(),
                    "mode": ["BANK", "UPI", "CHEQUE"][i % 3],
                    "reference": "RL-SUP-PAY-{:04d}".format(i),
                })
            save_progress("Purchase bills", i, purchases_count)
            time.sleep(0.015)

    # Invoices: stable marker in notes lets us recover an invoice if a run stops mid-way.
    invoice_by_marker = {}
    if invoices_count:
        summaries = as_list(api.call("GET", bp + "/invoices"), "invoices")
        for summary in summaries:
            invoice_id = summary.get("id")
            if invoice_id is None:
                continue
            detail = api.call("GET", bp + "/invoices/{}".format(invoice_id))
            note = detail.get("notes") or ""
            if "REAL-LIFE-SEED:RL-INV-" in note:
                marker = note.split("REAL-LIFE-SEED:")[-1].split()[0].strip()
                invoice_by_marker[marker] = detail
        customers_for_invoice = [c for c in as_list(api.call("GET", bp + "/customers"), "customers") if c.get("id")]
        products_for_invoice = [p for p in product_rows if p.get("id") is not None]
        if not customers_for_invoice or not products_for_invoice:
            raise RuntimeError("Invoices require customers and stocked products.")
        today = dt.date.today()
        for i in range(1, invoices_count + 1):
            marker = "RL-INV-{:04d}".format(i)
            invoice = invoice_by_marker.get(marker)
            invoice_date = today - dt.timedelta(days=(i * 17) % 90)
            if invoice is None:
                customer = customers_for_invoice[(i * 13) % len(customers_for_invoice)]
                line_count = rng.randint(1, 4)
                chosen = [products_for_invoice[((i - 1) * 3 + j) % len(products_for_invoice)] for j in range(line_count)]
                items = []
                for p in chosen:
                    qty = rng.randint(1, 3)
                    items.append({
                        "productId": p["id"], "description": p.get("name", "Sample item"),
                        "hsnSac": p.get("hsnSac"), "quantity": qty, "unit": p.get("unit") or "NOS",
                        "unitPrice": float(money(p.get("salePrice") or 100)),
                        "discount": 0, "taxRate": float(p.get("taxRate") or 0), "discountPercent": 0,
                    })
                due_days = [0, 7, 15, 30][i % 4]
                invoice = api.call("POST", bp + "/invoices", {
                    "customerId": customer["id"], "customerName": customer.get("name"),
                    "customerGstin": customer.get("gstin"), "customerAddress": customer.get("billingAddress"),
                    "placeOfSupplyStateCode": customer.get("stateCode"),
                    "invoiceDate": invoice_date.isoformat(),
                    "dueDate": (invoice_date + dt.timedelta(days=due_days)).isoformat(),
                    "notes": "REAL-LIFE-SEED:{} sample invoice".format(marker),
                    "items": items,
                })
                invoice_by_marker[marker] = invoice
            # Mixed payment states. Target balance is stable, so reruns add only the missing amount.
            invoice_total = money(invoice.get("grandTotal"))
            current_paid = money(invoice.get("amountPaid"))
            ratio = [Decimal("0"), Decimal("0.35"), Decimal("0.70"), Decimal("1.00")][i % 4]
            target_paid = (invoice_total * ratio).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            delta = target_paid - current_paid
            if delta > Decimal("0.01") and invoice.get("status") != "CANCELLED":
                paid_on = min(today, invoice_date + dt.timedelta(days=min(10, max(0, (today - invoice_date).days))))
                api.call("POST", bp + "/invoices/{}/payments".format(invoice["id"]), {
                    "amount": float(delta), "paidOn": paid_on.isoformat(),
                    "mode": MODES[i % len(MODES)], "reference": "RL-CUST-PAY-{:04d}".format(i),
                })
            save_progress("Tax invoices", i, invoices_count)
            time.sleep(0.015)

    # Expenses: stable descriptions support dedupe without touching existing expenses.
    if expenses_count:
        existing_expenses = as_list(api.call("GET", bp + "/finance/expenses"), "expenses")
        expense_keys = {
            (str(e.get("expenseDate")), money(e.get("amount")), e.get("paymentMode"),
             e.get("category"), e.get("description"))
            for e in existing_expenses
        }
        today = dt.date.today()
        added_expenses = 0
        for i in range(1, expenses_count + 1):
            category, low, high = EXPENSE_CATEGORIES[(i - 1) % len(EXPENSE_CATEGORIES)]
            date_value = (today - dt.timedelta(days=(i * 11) % 180)).isoformat()
            amount = money(rng.randint(low, high))
            mode = MODES[i % len(MODES)]
            description = "REAL-LIFE-SEED:RL-EXP-{:04d} {}".format(i, category.lower())
            key = (date_value, amount, mode, category, description)
            if key not in expense_keys:
                api.call("POST", bp + "/finance/expenses", {
                    "expenseDate": date_value, "amount": float(amount), "paymentMode": mode,
                    "category": category, "description": description,
                })
                expense_keys.add(key)
                added_expenses += 1
            save_progress("Expenses", i, expenses_count)
        print("Expenses added this run: {}".format(added_expenses))

    # Final API-backed count summary.
    final_products = as_list(api.call("GET", bp + "/products"), "products")
    final_customers = as_list(api.call("GET", bp + "/customers"), "customers")
    final_suppliers = as_list(api.call("GET", bp + "/suppliers"), "suppliers")
    final_employees = as_list(api.call("GET", bp + "/employees"), "employees")
    final_purchases = as_list(api.call("GET", bp + "/purchases"), "purchases") if purchases_count else []
    final_invoices = as_list(api.call("GET", bp + "/invoices"), "invoices") if invoices_count else []
    final_expenses = as_list(api.call("GET", bp + "/finance/expenses"), "expenses") if expenses_count else []

    print("\nREAL-LIFE SAMPLE DATA LOAD FINISHED")
    print("Business: {} (id {})".format(business.get("name", "Business"), business_id))
    print("API totals: {} products, {} customers, {} suppliers, {} employees".format(
        len(final_products), len(final_customers), len(final_suppliers), len(final_employees)))
    if purchases_count:
        print("API totals: {} purchase bills".format(len(final_purchases)))
    if invoices_count:
        print("API totals: {} tax invoices".format(len(final_invoices)))
    if expenses_count:
        print("API totals: {} expenses".format(len(final_expenses)))
    print("Existing records were preserved; POS shifts/checkouts were not generated.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except RuntimeError as exc:
        print("ERROR: {}".format(exc), file=sys.stderr)
        sys.exit(1)

