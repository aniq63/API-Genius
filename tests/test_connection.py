import pytest
from sqlalchemy import text

from database.connection import engine


def test_database_environment_is_configured():
    assert engine.url.database == "postgres"
    assert engine.url.username
    assert engine.url.password


def test_database_connection():
    """Verify that the configured database accepts a live SQL query."""

    try:
        with engine.connect() as connection:
            result = connection.execute(text("SELECT 1")).scalar_one()
        assert result == 1
    except Exception as exc:
        pytest.fail(f"Database connection failed: {exc}")
