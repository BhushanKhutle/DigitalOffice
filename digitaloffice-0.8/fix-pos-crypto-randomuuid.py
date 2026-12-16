#!/usr/bin/env python3
from pathlib import Path

path = Path("frontend/src/pages/app/POS.tsx")
source = path.read_text()

old_anchor = """const smallLabel = 'text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400';

export default function POS() {"""
new_anchor = """const smallLabel = 'text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400';

// randomUUID() may be unavailable on insecure HTTP origins in some browsers.
// Prefer cryptographically strong getRandomValues() when randomUUID() is unavailable.
function createCheckoutKey(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  // Last-resort uniqueness fallback; this key is for idempotency, not authentication.
  return `pos-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
}

export default function POS() {"""

old_init = "const [checkoutKey, setCheckoutKey] = useState(() => crypto.randomUUID());"
new_init = "const [checkoutKey, setCheckoutKey] = useState(() => createCheckoutKey());"
old_reset = "setCheckoutKey(crypto.randomUUID());"
new_reset = "setCheckoutKey(createCheckoutKey());"

checks = [
    (old_anchor, new_anchor, "helper insertion anchor"),
    (old_init, new_init, "initial checkout key"),
    (old_reset, new_reset, "checkout key reset"),
]
for old, new, label in checks:
    count = source.count(old)
    if count != 1:
        raise SystemExit(f"STOP: expected exactly one {label}, found {count}; file left unchanged.")

updated = source.replace(old_anchor, new_anchor, 1)
updated = updated.replace(old_init, new_init, 1)
updated = updated.replace(old_reset, new_reset, 1)

backup = path.with_suffix(path.suffix + ".pre-crypto-fix.bak")
if backup.exists():
    raise SystemExit(f"STOP: backup already exists: {backup}; file left unchanged.")
backup.write_text(source)
path.write_text(updated)
print(f"Updated: {path}")
print(f"Backup:  {backup}")
print("Replaced both crypto.randomUUID() calls.")

