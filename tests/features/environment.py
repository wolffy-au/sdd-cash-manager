"""Behave environment hooks: a fresh app, DB, and authenticated client per scenario.

Uses an isolated temp-directory SQLite file rather than the default
`./sdd_cash_manager.db` dev database path, so running behave (locally or via
scripts/pre_push_checks.sh) never deletes a developer's local data.
"""

import os
import sys
import tempfile
from pathlib import Path

os.environ.setdefault("SDD_CASH_MANAGER_SECURITY_ENABLED", "true")

_SRC_DIR = str(Path(__file__).resolve().parents[2] / "src")
if _SRC_DIR not in sys.path:
    sys.path.insert(0, _SRC_DIR)

_DB_DIR = tempfile.TemporaryDirectory(prefix="sdd_cash_manager_behave_")
_DB_PATH = Path(_DB_DIR.name) / "behave.db"
os.environ["SDD_CASH_MANAGER_DATABASE_URL"] = f"sqlite:///{_DB_PATH}"

from fastapi.testclient import TestClient  # noqa: E402

from sdd_cash_manager.database import create_tables, engine  # noqa: E402
from sdd_cash_manager.main import app  # noqa: E402


def _reset_database() -> None:
    engine.dispose()
    if _DB_PATH.exists():
        _DB_PATH.unlink()
    create_tables()


def before_scenario(context, scenario) -> None:
    """Give each scenario a clean database and a fresh test client."""
    _reset_database()
    context.client = TestClient(app)


def after_scenario(context, scenario) -> None:
    """Dispose the client and database file so no scenario leaks state."""
    context.client.close()
    engine.dispose()
    if _DB_PATH.exists():
        _DB_PATH.unlink()


def after_all(context) -> None:
    """Clean up the temp directory holding the isolated behave database."""
    _DB_DIR.cleanup()
