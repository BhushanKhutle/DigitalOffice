#!/usr/bin/env python3
"""
DigitalOffice.work - sample data loader (testing only).

Adds 125 products (with opening stock), 15 customers, 8 suppliers and 10 employees to a business through the
public REST API, signing in with the dev/demo login. Uses only the Python standard
library - no pip install needed.

Usage (from the project root, with the stack running):
    python scripts/seed_sample_data.py
    python scripts/seed_sample_data.py --base-url http://localhost:3000   # via NGINX
    python scripts/seed_sample_data.py --email someone@test.com          # another test user
    python scripts/seed_sample_data.py --dry-run                         # print only

Safe to run more than once: products are matched by SKU and customers by name,
so existing records are skipped, not duplicated.

Requires DEV_LOGIN_ENABLED=true on the backend.
"""

import argparse
import json
import random
import string
import sys
import time
import urllib.error
import urllib.request

DEMO_EMAIL = "demo@digitaloffice.work"

# ---------------------------------------------------------------------------
# Catalogue: (category, HSN/SAC, GST %, unit, price range (min, max), is_service, items)
# HSN codes and rates are representative samples for testing, NOT tax advice.
# ---------------------------------------------------------------------------
CATALOGUE = [
    ("ELE", "8536", 18, "NOS", (40, 650), False, [
        "Switch 6A", "Switch 16A", "Socket 6A", "Socket 16A", "MCB 16A SP",
        "MCB 32A DP", "Modular Plate 4M", "Modular Plate 8M", "Fan Regulator", "Doorbell Ding-Dong"]),
    ("LIT", "8539", 12, "NOS", (60, 1200), False, [
        "LED Bulb 5W", "LED Bulb 12W", "LED Bulb 15W", "LED Tube 20W", "LED Batten 36W",
        "LED Panel 12W Round", "LED Panel 18W Square", "Emergency Light", "Street Light 30W", "Rope Light 5m"]),
    ("WIR", "8544", 18, "ROLL", (450, 6500), False, [
        "Copper Wire 0.75mm (90m)", "Copper Wire 1mm (90m)", "Copper Wire 2.5mm (90m)", "Copper Wire 4mm (90m)",
        "Copper Wire 6mm (90m)", "LAN Cable Cat6 (305m)", "Coaxial Cable RG6 (90m)", "Flexible Cable 3-Core (90m)",
        "Speaker Wire (30m)", "Telephone Wire 2-Pair (90m)"]),
    ("FAN", "8414", 18, "NOS", (900, 7500), False, [
        "Table Fan 400mm", "Pedestal Fan 400mm", "Wall Fan 400mm", "Exhaust Fan 150mm", "Exhaust Fan 250mm",
        "Ceiling Fan 900mm", "Ceiling Fan 1400mm", "BLDC Ceiling Fan 1200mm", "Air Cooler 50L", "Tower Fan"]),
    ("PLB", "3917", 18, "NOS", (15, 1400), False, [
        "PVC Pipe 1/2in (3m)", "PVC Pipe 1in (3m)", "CPVC Pipe 3/4in (3m)", "PVC Elbow 1/2in", "PVC Tee 1in",
        "Ball Valve 1/2in", "Bib Cock Brass", "Pillar Cock Brass", "Health Faucet Set", "Overhead Shower 6in"]),
    ("HTL", "8205", 18, "NOS", (80, 750), False, [
        "Screwdriver Set 6pc", "Combination Plier 8in", "Claw Hammer 500g", "Adjustable Wrench 10in",
        "Measuring Tape 5m", "Hacksaw Frame 12in", "Utility Knife", "Allen Key Set 9pc", "Spirit Level 12in",
        "Wire Stripper"]),
    ("PWT", "8467", 18, "NOS", (350, 9500), False, [
        "Drill Machine 13mm", "Angle Grinder 4in", "Cordless Drill 12V", "Jigsaw 650W", "Heat Gun 2000W",
        "Air Blower 600W", "Impact Driver 18V", "Rotary Hammer 26mm", "Glue Gun 40W", "Soldering Iron 60W"]),
    ("PNT", "3209", 18, "LTR", (90, 2400), False, [
        "Interior Emulsion White 1L", "Interior Emulsion White 4L", "Exterior Emulsion 4L", "Enamel Black 1L",
        "Wall Primer 1L", "Wood Varnish 1L", "Metal Primer 1L", "Wood Polish 1L", "Waterproof Coat 1L",
        "Texture Paint 1L"]),
    ("STN", "4820", 12, "NOS", (20, 420), False, [
        "A4 Copier Paper (500 sheets)", "Notebook 200 Pages", "Ball Pen Blue (Box of 10)", "Gel Pen Black (Box of 10)",
        "Stapler No.10", "Staple Pins No.10 (Box)", "Box File", "Highlighter Set 5 Colours",
        "Whiteboard Marker (Pack of 4)", "Sticky Notes 3x3"]),
    ("GRC", "1006", 5, "KG", (40, 320), False, [
        "Basmati Rice", "Sona Masoori Rice", "Toor Dal", "Moong Dal", "Chana Dal",
        "Sugar", "Wheat Atta", "Besan", "Poha", "Rava"]),
    ("PCR", "3401", 18, "NOS", (25, 350), False, [
        "Bath Soap 100g", "Shampoo 180ml", "Toothpaste 150g", "Toothbrush Medium", "Hand Wash 200ml",
        "Face Wash 100g", "Hair Oil 200ml", "Body Lotion 200ml", "Deodorant 150ml", "Shaving Cream 70g"]),
    ("MOB", "8504", 18, "NOS", (99, 1999), False, [
        "USB-C Charger 20W", "Fast Charger 33W", "USB-C Cable 1m", "Lightning Cable 1m", "Power Bank 10000mAh",
        "Power Bank 20000mAh", "Wired Earphones", "Bluetooth Earbuds", "Phone Back Cover", "Tempered Glass"]),
    ("SRV", "9987", 18, "JOB", (150, 2500), True, [
        "Installation Charges", "Repair Service", "Annual Maintenance Visit", "Site Inspection",
        "Wiring Labour (per point)"]),
]

CUSTOMERS = [
    # name, state code, city/address, has GSTIN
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

FIRST = ["Rahul", "Priya", "Amit", "Sneha", "Vikram", "Anjali", "Suresh", "Kavita", "Rohan", "Meera"]

SUPPLIERS = [
    # name, state code, address
    ("Havells Distributors Mumbai", "27", "Lamington Road, Mumbai 400007"),
    ("Polycab Wires Agency", "24", "GIDC Estate, Vadodara 390010"),
    ("Crompton Fans Depot", "27", "Bhiwandi Warehouse Zone, Thane 421302"),
    ("Asian Paints Stockist", "27", "Kurla West, Mumbai 400070"),
    ("Bosch Tools Wholesale", "29", "Peenya Industrial Area, Bengaluru 560058"),
    ("Supreme Pipes Trading", "27", "MIDC Taloja, Navi Mumbai 410208"),
    ("Classmate Stationery Supply", "36", "Begum Bazar, Hyderabad 500012"),
    ("Delhi FMCG Wholesalers", "07", "Khari Baoli, Delhi 110006"),
]

EMPLOYEES = [
    # code, name, designation, monthly salary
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


# ---------------------------------------------------------------------------
# HTTP helpers (stdlib only)
# ---------------------------------------------------------------------------
class Api:
    def __init__(self, base_url: str):
        self.base = base_url.rstrip("/") + "/api"
        self.token = None

    def call(self, method: str, path: str, body=None):
        data = json.dumps(body).encode("utf-8") if body is not None else None
        headers = {"Accept": "application/json"}
        if data is not None:
            headers["Content-Type"] = "application/json"
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"

        for attempt in range(5):
            req = urllib.request.Request(self.base + path, data=data, method=method, headers=headers)
            try:
                with urllib.request.urlopen(req, timeout=30) as res:
                    raw = res.read()
                    return json.loads(raw) if raw else None
            except urllib.error.HTTPError as e:
                if e.code in (429, 502, 503) and attempt < 4:  # NGINX rate limit / backend starting
                    time.sleep(1.5 * (attempt + 1))
                    continue
                detail = e.read().decode("utf-8", errors="replace")
                raise RuntimeError(f"{method} {path} -> HTTP {e.code}: {detail}") from None
            except urllib.error.URLError as e:
                raise RuntimeError(f"Cannot reach {self.base}: {e.reason}. Is the backend running?") from None
        raise RuntimeError(f"{method} {path} failed after retries")


# ---------------------------------------------------------------------------
# Data builders
# ---------------------------------------------------------------------------
def make_gstin(rng: random.Random, state: str) -> str:
    """Format-valid sample GSTIN (checksum not computed - test data only)."""
    letters = string.ascii_uppercase
    pan = "".join(rng.choice(letters) for _ in range(3)) + rng.choice("CPFH") + rng.choice(letters)
    pan += f"{rng.randint(1000, 9999)}" + rng.choice(letters)
    return f"{state}{pan}1Z{rng.choice(string.digits + letters)}"


def build_products(rng: random.Random):
    products = []
    for code, hsn, rate, unit, (lo, hi), is_service, names in CATALOGUE:
        for i, name in enumerate(names, start=1):
            price = round(rng.uniform(lo, hi) / 5) * 5 or lo
            cost = round(price * rng.uniform(0.62, 0.82), 2)
            if is_service:
                opening, low = None, 0
            else:
                low = rng.choice([5, 10, 15, 20])
                # ~15% of items start at or below their low-stock level, to exercise alerts
                opening = rng.randint(0, low) if rng.random() < 0.15 else rng.randint(low + 5, 250)
            products.append({
                "name": name,
                "sku": f"{code}-{i:03d}",
                "barcode": "" if is_service else f"890{rng.randint(10**9, 10**10 - 1)}",
                "hsnSac": hsn,
                "unit": unit,
                "salePrice": float(price),
                "purchasePrice": 0.0 if is_service else cost,
                "taxRate": float(rate),
                "lowStockThreshold": float(low),
                "service": is_service,
                "openingStock": opening,
            })
    return products


def build_customers(rng: random.Random):
    out = []
    for i, (name, state, address, has_gstin) in enumerate(CUSTOMERS):
        contact = FIRST[i % len(FIRST)]
        slug = "".join(ch for ch in name.lower() if ch.isalnum())[:14]
        out.append({
            "name": name,
            "gstin": make_gstin(rng, state) if has_gstin else "",
            "stateCode": state,
            "billingAddress": address,
            "phone": "" if name.startswith("Walk-in") else f"+91 9{rng.randint(100000000, 999999999)}",
            "email": "" if name.startswith("Walk-in") else f"{contact.lower()}@{slug}.example",
        })
    return out


# ---------------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser(description="Load sample products and customers into DigitalOffice.")
    ap.add_argument("--base-url", default="http://localhost:8081",
                    help="Backend URL (default http://localhost:8081). Use http://localhost:3000 to go via NGINX.")
    ap.add_argument("--email", default=DEMO_EMAIL, help=f"Dev-login email (default {DEMO_EMAIL})")
    ap.add_argument("--business-id", type=int, help="Target business id (default: first business of the user)")
    ap.add_argument("--seed", type=int, default=42, help="Random seed, for repeatable data")
    ap.add_argument("--dry-run", action="store_true", help="Print what would be created, send nothing")
    args = ap.parse_args()

    rng = random.Random(args.seed)
    products = build_products(rng)
    customers = build_customers(rng)
    print(f"Prepared {len(products)} products and {len(customers)} customers.")

    if args.dry_run:
        for p in products[:5]:
            print("  product:", json.dumps(p))
        for c in customers[:3]:
            print("  customer:", json.dumps(c))
        print("Dry run - nothing sent.")
        return 0

    api = Api(args.base_url)

    # 1) Sign in (dev login)
    auth = api.call("POST", "/auth/dev-login", {"email": args.email, "name": "Demo User"})
    api.token = auth["token"]
    print(f"Signed in as {auth['user'].get('email')}")

    # 2) Pick business
    businesses = api.call("GET", "/businesses")
    if not businesses:
        print("This user has no business yet. Sign in once in the browser and create the Business Profile, "
              "or use the demo user.", file=sys.stderr)
        return 1
    if args.business_id:
        biz = next((b for b in businesses if b["id"] == args.business_id), None)
        if not biz:
            print(f"Business {args.business_id} not found for this user.", file=sys.stderr)
            return 1
    else:
        biz = businesses[0]
    bp = f"/businesses/{biz['id']}"
    print(f"Target business: {biz['name']} (id {biz['id']})")

    # 3) Customers (skip existing names)
    existing_customers = {c["name"].strip().lower() for c in api.call("GET", f"{bp}/customers")}
    added_c = skipped_c = 0
    for c in customers:
        if c["name"].lower() in existing_customers:
            skipped_c += 1
            continue
        api.call("POST", f"{bp}/customers", c)
        added_c += 1
        time.sleep(0.05)
    print(f"Customers: {added_c} added, {skipped_c} already existed")

    # 4) Products (skip existing SKUs)
    existing_skus = {(pv["product"].get("sku") or "").upper() for pv in api.call("GET", f"{bp}/products")}
    added_p = skipped_p = failed_p = 0
    for i, p in enumerate(products, start=1):
        if p["sku"].upper() in existing_skus:
            skipped_p += 1
            continue
        try:
            api.call("POST", f"{bp}/products", p)
            added_p += 1
        except RuntimeError as e:
            failed_p += 1
            print(f"  ! {p['sku']} {p['name']}: {e}", file=sys.stderr)
        if i % 25 == 0:
            print(f"  ...{i}/{len(products)}")
        time.sleep(0.05)
    print(f"Products: {added_p} added, {skipped_p} already existed, {failed_p} failed")

    # 5) Suppliers (skip existing names) - needs backend with V3 (purchases module)
    try:
        existing_s = {s["supplier"]["name"].strip().lower() for s in api.call("GET", f"{bp}/suppliers")}
        added_s = 0
        for name, state, address in SUPPLIERS:
            if name.lower() in existing_s:
                continue
            slug = "".join(ch for ch in name.lower() if ch.isalnum())[:14]
            api.call("POST", f"{bp}/suppliers", {
                "name": name, "gstin": make_gstin(rng, state), "stateCode": state, "address": address,
                "phone": f"+91 9{rng.randint(100000000, 999999999)}", "email": f"orders@{slug}.example",
            })
            added_s += 1
            time.sleep(0.05)
        print(f"Suppliers: {added_s} added")
    except RuntimeError as e:
        print(f"Suppliers skipped ({e}). Is the backend updated to the version with Purchases?", file=sys.stderr)

    # 6) Employees (skip existing names)
    try:
        existing_e = {e["name"].strip().lower() for e in api.call("GET", f"{bp}/employees")}
        added_e = 0
        for code, name, designation, salary in EMPLOYEES:
            if name.lower() in existing_e:
                continue
            first = name.split()[0].lower()
            api.call("POST", f"{bp}/employees", {
                "employeeCode": code, "name": name, "designation": designation, "monthlySalary": salary,
                "phone": f"+91 9{rng.randint(100000000, 999999999)}", "email": f"{first}@demotraders.example",
                "joiningDate": f"20{rng.randint(19, 25)}-{rng.randint(1, 12):02d}-01", "active": True,
            })
            added_e += 1
            time.sleep(0.05)
        print(f"Employees: {added_e} added")
    except RuntimeError as e:
        print(f"Employees skipped ({e}). Is the backend updated to the version with HR?", file=sys.stderr)

    low = sum(1 for pv in api.call("GET", f"{bp}/products") if pv.get("lowStock"))
    print(f"Done. {low} products are currently at/below their low-stock level.")
    return 0 if failed_p == 0 else 2


if __name__ == "__main__":
    try:
        sys.exit(main())
    except RuntimeError as err:
        print(f"ERROR: {err}", file=sys.stderr)
        sys.exit(1)
