"""Project-wide local quality gate runner for harvik_space.

Executes backend linting, type checking, automated tests, frontend lint/types/tests/build,
and tracked-file secret hygiene checks without requiring external paid tools.
"""

from pathlib import Path
import re
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"

SECRET_PATTERNS = [
    re.compile(r"BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY"),
]


def run_step(name: str, cmd: list[str], cwd: Path) -> bool:
    print(f"\n=== [{name}] ({cwd.name}) ===")
    proc = subprocess.run(cmd, cwd=str(cwd), shell=(sys.platform == "win32" and cmd[0] in ("npm", "npx")))
    status = "PASS" if proc.returncode == 0 else f"FAIL (exit {proc.returncode})"
    print(f"--- [{name}]: {status}")
    return proc.returncode == 0


def check_tracked_secrets() -> bool:
    print("\n=== [Secret Hygiene Check] ===")
    if not shutil.which("git"):
        print("git not found, skipping tracked-file scan")
        return True
    files = subprocess.check_output(["git", "ls-files"], cwd=str(ROOT), text=True).splitlines()
    for rel in files:
        if re.search(r"(^|/)\.env(\..+)?$", rel) and not rel.endswith(".env.example"):
            print(f"ERROR: Environment file tracked in git: {rel}")
            return False
        if re.search(r"\.(pem|key|crt|p12)$", rel):
            print(f"ERROR: Key/certificate file tracked in git: {rel}")
            return False
        path = ROOT / rel
        if path.is_file() and path.suffix in {".py", ".ts", ".tsx", ".yml", ".yaml", ".json"}:
            text = path.read_text(encoding="utf-8", errors="ignore")
            for pat in SECRET_PATTERNS:
                if pat.search(text):
                    print(f"ERROR: Private key material matched in {rel}")
                    return False
    print("--- [Secret Hygiene Check]: PASS")
    return True


def main() -> int:
    with_audit = "--with-audit" in sys.argv[1:]
    results = [
        check_tracked_secrets(),
        run_step("Backend Ruff", [sys.executable, "-m", "ruff", "check", "app/", "tests/"], BACKEND_DIR),
        run_step("Backend Mypy", [sys.executable, "-m", "mypy", "app"], BACKEND_DIR),
        run_step("Backend Pytest", [sys.executable, "-m", "pytest", "tests/", "-q"], BACKEND_DIR),
        run_step("Frontend ESLint", ["npm", "run", "lint"], FRONTEND_DIR),
        run_step("Frontend TypeScript", ["npx", "tsc", "--noEmit"], FRONTEND_DIR),
        run_step("Frontend Vitest", ["npm", "test"], FRONTEND_DIR),
        run_step("Frontend Production Build", ["npm", "run", "build"], FRONTEND_DIR),
    ]
    if with_audit:
        results.append(
            run_step(
                "Backend Dependency Audit",
                [sys.executable, "-m", "pip_audit", "-r", "requirements.txt"],
                BACKEND_DIR,
            )
        )
        results.append(
            run_step("Frontend Production Audit", ["npm", "audit", "--omit=dev"], FRONTEND_DIR)
        )
    failed = sum(1 for ok in results if not ok)
    print(f"\nQuality Gate Summary: {len(results) - failed}/{len(results)} passed")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
