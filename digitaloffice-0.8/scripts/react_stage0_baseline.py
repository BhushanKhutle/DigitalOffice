#!/usr/bin/env python3
"""Stage 0: create a read-only React project baseline report.

Run from digitaloffice-0.8:
  python3 scripts/react_stage0_baseline.py
  python3 scripts/react_stage0_baseline.py --run-build
"""
from __future__ import annotations
import argparse, hashlib, json, subprocess, sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "frontend"
SRC = FRONTEND / "src"

def run(cmd, cwd=ROOT):
    try:
        p = subprocess.run(cmd, cwd=cwd, text=True, capture_output=True, check=False)
        return {"command": " ".join(cmd), "returncode": p.returncode,
                "stdout": p.stdout[-30000:], "stderr": p.stderr[-12000:]}
    except FileNotFoundError as e:
        return {"command": " ".join(cmd), "returncode": 127, "stdout": "", "stderr": str(e)}

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run-build", action="store_true")
    args = ap.parse_args()
    if not (FRONTEND / "package.json").is_file() or not SRC.is_dir():
        print(f"ERROR: expected frontend/package.json and frontend/src under {ROOT}", file=sys.stderr)
        return 2

    stamp = datetime.now().astimezone().strftime("%Y%m%d-%H%M%S")
    out = ROOT / ".react-audit" / f"stage0-{stamp}"
    out.mkdir(parents=True, exist_ok=False)
    files = sorted(p for p in SRC.rglob("*") if p.is_file() and p.suffix.lower() in
                   {".ts", ".tsx", ".js", ".jsx", ".css"})
    backups = [str(p.relative_to(ROOT)) for p in files
               if any(x in p.name.lower() for x in ("backup", "bak", ".orig", ".rej"))]
    pages = [str(p.relative_to(ROOT)) for p in files if "/pages/" in p.as_posix()]
    components = [str(p.relative_to(ROOT)) for p in files if "/components/" in p.as_posix()]
    package = json.loads((FRONTEND / "package.json").read_text(encoding="utf-8"))

    result = {
        "created_at": datetime.now().astimezone().isoformat(),
        "project_root": str(ROOT),
        "branch": run(["git", "branch", "--show-current"])["stdout"].strip(),
        "head": run(["git", "rev-parse", "HEAD"])["stdout"].strip(),
        "git_status": run(["git", "status", "--short", "--branch"]),
        "git_diff_stat": run(["git", "diff", "--stat"]),
        "git_porcelain": run(["git", "status", "--porcelain=v1", "--untracked-files=all"])["stdout"],
        "frontend_package": {k: package.get(k) for k in ("name", "version", "scripts", "dependencies", "devDependencies")},
        "node_version": run(["node", "--version"], FRONTEND),
        "npm_version": run(["npm", "--version"], FRONTEND),
        "typescript_version": run(["npx", "tsc", "--version"], FRONTEND),
        "inventory": {
            "source_file_count": len(files), "page_file_count": len(pages),
            "component_file_count": len(components), "backup_like_files": backups,
            "pages": pages, "components": components,
            "sha256": {str(p.relative_to(ROOT)): digest(p) for p in files},
        },
    }
    if args.run_build:
        print("Running baseline npm run build ...")
        result["baseline_build"] = run(["npm", "run", "build"], FRONTEND)

    (out / "baseline.json").write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8")
    status = result["git_status"]["stdout"].strip() or "(clean)"
    lines = [
        "# DigitalOffice React Stage 0 Baseline", "",
        f"- Created: {result['created_at']}",
        f"- Branch: `{result['branch'] or 'unknown'}`",
        f"- HEAD: `{result['head'] or 'unknown'}`",
        f"- Frontend source files: {len(files)}",
        f"- Page files: {len(pages)}",
        f"- Component files: {len(components)}",
        f"- Backup-like files inside src: {len(backups)}", "",
        "## Git status", "```text", status, "```", "",
        "## Backup-like files inside frontend/src",
    ]
    lines += [f"- `{x}`" for x in backups] or ["- None found"]
    if args.run_build:
        b = result["baseline_build"]
        lines += ["", "## Baseline build", f"- Exit code: {b['returncode']}",
                  "```text", (b["stdout"] + "\n" + b["stderr"]).strip()[-12000:], "```"]
    lines += ["", "## Safety", "- Application source files were not modified.",
              "- Review Git status and baseline build before applying Stage 1.",
              "- SHA-256 hashes are recorded in baseline.json."]
    (out / "README.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Stage 0 completed: {out}")
    print(f"Report: {out / 'README.md'}")
    print(f"Inventory: {out / 'baseline.json'}")
    if args.run_build and result["baseline_build"]["returncode"] != 0:
        print("WARNING: baseline build failed; record it as a pre-existing baseline issue.")
        return 1
    return 0

if __name__ == "__main__":
    raise SystemExit(main())

