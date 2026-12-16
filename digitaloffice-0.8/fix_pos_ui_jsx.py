#!/usr/bin/env python3
from pathlib import Path
from datetime import datetime
import shutil, sys

root = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path.cwd()
target = root / "frontend/src/pages/app/POS.tsx"
if not target.is_file():
    raise SystemExit("POS.tsx not found. Run from digitaloffice-0.8 or pass the project path.")

src = target.read_text()
bad = 'onChange={e => setSearch(e.target.value)}/></div></div>\n          </div>\n          <div className="grid max-h-[calc(100vh-340px)]'
good = 'onChange={e => setSearch(e.target.value)}/></div>\n          </div>\n          <div className="grid max-h-[calc(100vh-340px)]'

count = src.count(bad)
if count != 1:
    raise SystemExit(f"Expected exactly one known malformed JSX boundary, found {count}. No files changed.")

stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
backup = target.with_name(f"POS.tsx.pre-jsx-fix-{stamp}.bak")
shutil.copy2(target, backup)
target.write_text(src.replace(bad, good, 1))
print("Fixed extra closing JSX div in POS.tsx.")
print(f"Backup: {backup}")
print("Now run: cd frontend && npm run build")

