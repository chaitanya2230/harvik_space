"""Cross-platform PostgreSQL backup and restore helper for harvik_space.

Uses Docker Compose's postgres container (`docker compose exec -T postgres`) so no
external paid backup tools or host pg_dump binaries are required.

Examples:
    python scripts/backup_db.py backup --output backups/harvik_20261220.sql
    python scripts/backup_db.py restore --input backups/harvik_20261220.sql --confirm
"""

import argparse
import os
from pathlib import Path
import subprocess
import sys

from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parent.parent


def _load_db_config() -> tuple[str, str]:
    env_vals = dotenv_values(ROOT / ".env")
    user = os.environ.get("POSTGRES_USER") or env_vals.get("POSTGRES_USER") or "harvik_user"
    db = os.environ.get("POSTGRES_DB") or env_vals.get("POSTGRES_DB") or "harvik_space"
    return str(user), str(db)


def run_backup(output_path: Path, service: str) -> int:
    user, db = _load_db_config()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["docker", "compose", "exec", "-T", service, "pg_dump", "-U", user, "-d", db]
    with open(output_path, "wb") as f:
        proc = subprocess.run(cmd, cwd=str(ROOT), stdout=f)
    if proc.returncode == 0:
        print(f"Backup written to {output_path} ({output_path.stat().st_size} bytes)")
    return proc.returncode


def run_restore(input_path: Path, service: str, confirm: bool) -> int:
    if not confirm:
        print("Refusing to restore without --confirm (this overwrites database contents).", file=sys.stderr)
        return 2
    if not input_path.is_file():
        print(f"Backup file not found: {input_path}", file=sys.stderr)
        return 1
    user, db = _load_db_config()
    cmd = ["docker", "compose", "exec", "-T", service, "psql", "-U", user, "-d", db, "-v", "ON_ERROR_STOP=1"]
    with open(input_path, "rb") as f:
        proc = subprocess.run(cmd, cwd=str(ROOT), stdin=f)
    if proc.returncode == 0:
        print(f"Database '{db}' restored from {input_path}")
    return proc.returncode


def main() -> int:
    parser = argparse.ArgumentParser(description="Harvik Space PostgreSQL backup & restore helper")
    sub = parser.add_subparsers(dest="action", required=True)

    b = sub.add_parser("backup", help="Dump PostgreSQL database to SQL file")
    b.add_argument("--output", required=True, type=Path)
    b.add_argument("--service", default="postgres")

    r = sub.add_parser("restore", help="Restore PostgreSQL database from SQL file")
    r.add_argument("--input", required=True, type=Path)
    r.add_argument("--service", default="postgres")
    r.add_argument("--confirm", action="store_true", help="Required confirmation flag")

    args = parser.parse_args()
    if args.action == "backup":
        return run_backup(args.output, args.service)
    return run_restore(args.input, args.service, args.confirm)


if __name__ == "__main__":
    raise SystemExit(main())
