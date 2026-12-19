import sys
import os
from logging.config import fileConfig

from sqlalchemy import engine_from_config
from sqlalchemy import pool

from alembic import context

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from app.database import Base

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """Run migrations in "offline" mode.

    This is useful to generate SQL scripts without needing a database connection.
    """
    url = os.environ.get(
        "SQLALCHEMY_DATABASE_URL",
        'postgresql://harvik_user:change_me@postgres:5432/harvik_space',
    )
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "simple"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in "online" mode.

    In this scenario we need to create an Engine
    and associate a connection with the context.
    """
    connectable = engine_from_config(
        {"sqlalchemy.url": os.environ.get(
            "SQLALCHEMY_DATABASE_URL",
            'postgresql://harvik_user:change_me@postgres:5432/harvik_space',
        )},
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata
        )
        with context.begin_transaction():
            context.run_migrations()