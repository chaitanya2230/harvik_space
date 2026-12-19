"""Basic tests for the harvik_space backend."""

import pytest

from app.config import settings


def test_settings_exist():
    """Verify that settings are properly loaded."""
    assert settings.app_name == "harvik_space"
    assert settings.app_version == "0.1.0"


def test_database_url_format():
    """Verify the database URL is properly formatted."""
    from app.config import get_database_url
    url = get_database_url()
    assert "postgresql" in url
    assert "harvik_space" in url