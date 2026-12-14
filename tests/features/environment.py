"""Behave environment hooks: a fresh app, DB, and authenticated client per scenario."""

import os
import sys
from pathlib import Path

os.environ.setdefault("SDD_CASH_MANAGER_SECURITY_ENABLED", "true")

_SRC_DIR = str(Path(__file__).resolve().parents[2] / "src")
if _SRC_DIR not in sys.path:
    sys.path.insert(0, _SRC_DIR)

from fastapi.testclient import TestClient  # noqa: E402

from sdd_cash_manager.database import create_tables, engine  # noqa: E402
from sdd_cash_manager.main import app  # noqa: E402

DB_PATH = Path("sdd_cash_manager.db")


def _reset_database() -> None:
    engine.dispose()
    if DB_PATH.exists():
        DB_PATH.unlink()
    create_tables()


def before_scenario(context, scenario) -> None:
    """Give each scenario a clean database and a fresh test client."""
    _reset_database()
    context.client = TestClient(app)


def after_scenario(context, scenario) -> None:
    """Dispose the client and database file so no scenario leaks state."""
    context.client.close()
    engine.dispose()
    if DB_PATH.exists():
        DB_PATH.unlink()
