#!/usr/bin/env python3
"""DigitalOffice POS Phase 1: financial integrity and checkout idempotency."""
from __future__ import annotations
import argparse
import datetime as dt
import sys
from pathlib import Path

MIGRATION = """-- POS Phase 1: persist a request fingerprint for safe checkout idempotency.
-- Existing rows remain NULL because their original request payloads are unavailable.
ALTER TABLE do_pos_checkouts
    ADD COLUMN request_hash VARCHAR(64);

ALTER TABLE do_pos_checkouts
    ADD CONSTRAINT ck_pos_checkout_request_hash
    CHECK (request_hash IS NULL OR request_hash ~ '^[0-9a-f]{64}$');
"""

FILES = {
    "cash": Path("digitaloffice-0.8/backend/src/main/java/work/digitaloffice/pos/PosController.java"),
    "report": Path("digitaloffice-0.8/backend/src/main/java/work/digitaloffice/pos/PosReportController.java"),
    "checkout": Path("digitaloffice-0.8/backend/src/main/java/work/digitaloffice/pos/PosCheckoutController.java"),
    "migration": Path("digitaloffice-0.8/backend/src/main/resources/db/migration/V16__pos_checkout_request_fingerprint.sql"),
}


def locate_root(value: str | None) -> Path:
    root = Path(value).expanduser().resolve() if value else Path.cwd().resolve()
    if (root / "digitaloffice-0.8").is_dir():
        return root
    if root.name == "digitaloffice-0.8" and (root / "backend").is_dir():
        return root.parent
    raise SystemExit(f"Cannot locate digitaloffice-0.8 under {root}; run from repo root or pass --root.")


def once(text: str, old: str, new: str, label: str) -> str:
    count = text.count(old)
    if count != 1:
        raise RuntimeError(f"{label}: expected one exact source anchor, found {count}; no files changed.")
    return text.replace(old, new, 1)


def patch_cash(source: str) -> str:
    old = '''  "FROM do_pos_shifts s LEFT JOIN do_pos_checkouts c ON c.shift_id=s.id " +
   "LEFT JOIN do_invoice_payments p ON p.invoice_id=c.invoice_id " +'''
    new = '''  "FROM do_pos_shifts s LEFT JOIN do_pos_checkouts c ON c.shift_id=s.id " +
   "LEFT JOIN do_invoices i ON i.id=c.invoice_id AND i.business_id=c.business_id AND i.status <> 'CANCELLED' " +
   "LEFT JOIN do_invoice_payments p ON p.invoice_id=i.id AND p.reversed_at IS NULL " +'''
    return once(source, old, new, "PosController cash-summary joins")


def patch_report(source: str) -> str:
    old_gross = '''                  (SELECT COALESCE(SUM(i.grand_total), 0) FROM do_pos_checkouts c
                   JOIN do_invoices i ON i.id = c.invoice_id AND i.business_id = c.business_id
                   WHERE c.business_id = ? AND c.created_at::date BETWEEN ? AND ?) AS "grossSales",'''
    new_gross = '''                  (SELECT COALESCE(SUM(i.grand_total), 0) FROM do_pos_checkouts c
                   JOIN do_invoices i ON i.id = c.invoice_id AND i.business_id = c.business_id
                   WHERE c.business_id = ? AND c.created_at::date BETWEEN ? AND ?
                     AND i.status <> 'CANCELLED') AS "grossSales",'''
    source = once(source, old_gross, new_gross, "POS report gross-sales filter")

    old_join = "JOIN do_invoice_payments p ON p.invoice_id = c.invoice_id"
    new_join = ("JOIN do_invoices i ON i.id = c.invoice_id AND i.business_id = c.business_id "
                "AND i.status <> 'CANCELLED'\n                   JOIN do_invoice_payments p ON p.invoice_id = i.id AND p.reversed_at IS NULL")
    count = source.count(old_join)
    if count != 5:
        raise RuntimeError(f"POS report payment joins: expected five, found {count}; no files changed.")
    source = source.replace(old_join, new_join)

    old_shift = '''                  SELECT c.shift_id, COUNT(*) AS checkout_count, SUM(i.grand_total) AS sales
                  FROM do_pos_checkouts c JOIN do_invoices i ON i.id = c.invoice_id
                  WHERE c.business_id = ? GROUP BY c.shift_id'''
    new_shift = '''                  SELECT c.shift_id, COUNT(*) AS checkout_count, SUM(i.grand_total) AS sales
                  FROM do_pos_checkouts c JOIN do_invoices i ON i.id = c.invoice_id AND i.business_id = c.business_id
                  WHERE c.business_id = ? AND i.status <> 'CANCELLED' GROUP BY c.shift_id'''
    return once(source, old_shift, new_shift, "POS report shift sales aggregate")


def patch_checkout(source: str) -> str:
    if "POS_PHASE1_FINANCIAL_INTEGRITY_V1" in source:
        raise RuntimeError("Checkout controller already contains the Phase 1 marker.")

    source = once(source,
'''import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;''',
'''import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;''', "checkout imports")

    source = once(source,
'''    public record CheckoutRequest(@NotBlank @Size(max = 64) @Pattern(regexp = "^[A-Za-z0-9-]{8,64}$") String requestKey,
                                  @NotNull Long shiftId,
                                  @Valid @NotNull InvoiceRequest invoice,
                                  @NotEmpty @Size(max = 3) List<@Valid Tender> tenders) {}
    public record CheckoutResponse''',
'''    public record CheckoutRequest(@NotBlank @Size(max = 64) @Pattern(regexp = "^[A-Za-z0-9-]{8,64}$") String requestKey,
                                  @NotNull Long shiftId,
                                  @Valid @NotNull InvoiceRequest invoice,
                                  @NotEmpty @Size(max = 3) List<@Valid Tender> tenders) {}
    // requestKey is excluded: the fingerprint covers the checkout operation itself.
    private record CheckoutFingerprint(Long shiftId, InvoiceRequest invoice, List<Tender> tenders) {}
    public record CheckoutResponse''', "checkout request record")

    source = once(source,
'''    private final JdbcTemplate jdbc;
    private final InvoiceService invoices;
    private final BusinessAccessService access;

    public PosCheckoutController(JdbcTemplate jdbc, InvoiceService invoices, BusinessAccessService access) {
        this.jdbc = jdbc;
        this.invoices = invoices;
        this.access = access;
    }''',
'''    private final JdbcTemplate jdbc;
    private final InvoiceService invoices;
    private final BusinessAccessService access;
    private final ObjectMapper objectMapper;

    public PosCheckoutController(JdbcTemplate jdbc, InvoiceService invoices, BusinessAccessService access,
                                 ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.invoices = invoices;
        this.access = access;
        this.objectMapper = objectMapper;
    }''', "checkout constructor")

    source = once(source,
'''        // Serialize retries with the same idempotency key before checking the ledger.
        var member = access.requirePermissionAndReturnMember(businessId, "POS");''',
'''        // POS_PHASE1_FINANCIAL_INTEGRITY_V1
        // Serialize retries with the same idempotency key before checking the ledger.
        var member = access.requirePermissionAndReturnMember(businessId, "POS");
        String requestHash = checkoutRequestHash(req);''', "checkout fingerprint calculation")

    source = once(source,
'''                "SELECT c.created_by, i.id, i.invoice_number, i.grand_total, i.amount_paid, i.payment_status " +
                "FROM do_pos_checkouts c JOIN do_invoices i ON i.id=c.invoice_id " +''',
'''                "SELECT c.created_by, c.request_hash, i.id, i.invoice_number, i.grand_total, i.amount_paid, i.payment_status " +
                "FROM do_pos_checkouts c JOIN do_invoices i ON i.id=c.invoice_id AND i.business_id=c.business_id " +''', "checkout replay lookup")

    source = once(source,
'''            Map<String,Object> p = prior.get(0);
            Object createdBy = p.get("created_by");''',
'''            Map<String,Object> p = prior.get(0);
            String storedHash = (String) p.get("request_hash");
            if (storedHash == null) {
                throw ApiException.conflict(
                        "This checkout predates request verification. Verify its invoice before starting another checkout.");
            }
            if (!MessageDigest.isEqual(
                    storedHash.getBytes(StandardCharsets.US_ASCII),
                    requestHash.getBytes(StandardCharsets.US_ASCII))) {
                throw ApiException.conflict(
                        "This checkout key was already used with different billing details. Verify the earlier invoice and start a new checkout.");
            }
            Object createdBy = p.get("created_by");''', "checkout replay hash validation")

    source = once(source,
'''        jdbc.update("INSERT INTO do_pos_checkouts(business_id,request_key,invoice_id,created_by,shift_id) VALUES(?,?,?,?,?)",
                businessId, req.requestKey(), saved.getId(), CurrentUser.id(), req.shiftId());''',
'''        jdbc.update("INSERT INTO do_pos_checkouts(business_id,request_key,invoice_id,created_by,shift_id,request_hash) VALUES(?,?,?,?,?,?)",
                businessId, req.requestKey(), saved.getId(), CurrentUser.id(), req.shiftId(), requestHash);''', "checkout ledger insert")

    source = once(source,
'''        return new CheckoutResponse(saved.getId(), saved.getInvoiceNumber(), saved.getGrandTotal(),
                saved.getAmountPaid(), change.max(BigDecimal.ZERO), saved.getPaymentStatus(), false);
    }
}''',
'''        return new CheckoutResponse(saved.getId(), saved.getInvoiceNumber(), saved.getGrandTotal(),
                saved.getAmountPaid(), change.max(BigDecimal.ZERO), saved.getPaymentStatus(), false);
    }

    private String checkoutRequestHash(CheckoutRequest req) {
        try {
            byte[] payload = objectMapper.writeValueAsBytes(
                    new CheckoutFingerprint(req.shiftId(), req.invoice(), req.tenders()));
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(payload));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Unable to fingerprint POS checkout request", e);
        } catch (NoSuchAlgorithmException e) {
            // SHA-256 is required by every supported Java runtime.
            throw new IllegalStateException("SHA-256 is unavailable", e);
        }
    }
}''', "checkout hash helper")
    return source


def main() -> int:
    parser = argparse.ArgumentParser(description="Apply DigitalOffice POS Phase 1 patch.")
    parser.add_argument("--root", help="DigitalOffice repository root; defaults to current directory.")
    parser.add_argument("--dry-run", action="store_true", help="Validate anchors without writing files.")
    args = parser.parse_args()
    root = locate_root(args.root)
    paths = {name: root / rel for name, rel in FILES.items()}
    for key in ("cash", "report", "checkout"):
        if not paths[key].is_file():
            raise SystemExit(f"Required source file not found: {paths[key]}")
    if paths["migration"].exists():
        raise SystemExit(f"Migration already exists: {paths['migration']}")
    migration_dir = paths["migration"].parent
    if not migration_dir.is_dir():
        raise SystemExit(f"Migration directory not found: {migration_dir}")
    if any(migration_dir.glob("V16__*.sql")):
        raise SystemExit("A V16 migration already exists; reconcile the migration sequence before applying.")

    originals = {key: paths[key].read_text(encoding="utf-8") for key in ("cash", "report", "checkout")}
    patched = {
        "cash": patch_cash(originals["cash"]),
        "report": patch_report(originals["report"]),
        "checkout": patch_checkout(originals["checkout"]),
    }
    print(f"Repository: {root}")
    print("Validated changes: cash summary, POS reports, checkout request fingerprint, V16 migration.")
    if args.dry_run:
        print("DRY RUN successful: no files changed and no backups created.")
        return 0

    stamp = dt.datetime.now().strftime("%Y%m%d_%H%M%S")
    for key in ("cash", "report", "checkout"):
        backup = paths[key].with_name(paths[key].name + f".phase1.bak_{stamp}")
        backup.write_text(originals[key], encoding="utf-8")
        print(f"Backup created: {backup}")
    for key in ("cash", "report", "checkout"):
        paths[key].write_text(patched[key], encoding="utf-8")
    paths["migration"].write_text(MIGRATION, encoding="utf-8")
    print("Phase 1 patch applied successfully.")
    return 0

if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"PATCH ABORTED: {exc}", file=sys.stderr)
        raise SystemExit(2)

