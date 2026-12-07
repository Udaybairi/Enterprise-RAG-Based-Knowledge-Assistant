"""Schema migrations (Alembic), run at startup or from the command line.

The migration scripts live in ``app/database/migrations`` so they ship wherever ``app/`` does (Docker
image, Vercel function bundle). ``backend/alembic.ini`` points the ``alembic`` CLI at the same folder.
"""
from __future__ import annotations

from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy.engine import Connection

MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"

# Objects that exist in the database but deliberately not in the ORM models, so autogenerate must not
# propose dropping them:
# * the pgvector table: owned by app/vectorstore/pgvector_store.py, its vector dimension depends on
#   EMBEDDING_DIMENSION, and it is only present when VECTOR_STORE=pgvector;
# * chunks.search_tsv and its GIN index: a PostgreSQL-only generated column (see the baseline migration).
UNMANAGED_COLUMNS = {("chunks", "search_tsv")}
UNMANAGED_INDEXES = {"ix_chunks_search_tsv"}


def include_object(obj, name, type_, reflected, compare_to) -> bool:
    """Alembic autogenerate filter: skip the unmanaged objects listed above."""
    if type_ == "table" and reflected and compare_to is None:
        return False  # a table no model describes (e.g. rag_vectors)
    if type_ == "column" and (obj.table.name, name) in UNMANAGED_COLUMNS:
        return False
    return not (type_ == "index" and name in UNMANAGED_INDEXES)


def alembic_config(connection: Connection | None = None) -> Config:
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    if connection is not None:
        cfg.attributes["connection"] = connection
    return cfg


def head_revision() -> str | None:
    return ScriptDirectory.from_config(alembic_config()).get_current_head()


def current_revision(connection: Connection) -> str | None:
    return MigrationContext.configure(connection).get_current_revision()


def upgrade(connection: Connection, revision: str = "head") -> None:
    """Apply pending migrations on ``connection`` (inside the caller's transaction)."""
    command.upgrade(alembic_config(connection), revision)


def schema_diff(connection: Connection) -> list:
    """Differences between the database and the ORM models (empty when they match)."""
    from alembic.autogenerate import compare_metadata

    from app.database import models  # noqa: F401  (register models)
    from app.database.session import Base

    ctx = MigrationContext.configure(connection, opts={"include_object": include_object, "compare_type": True})
    return compare_metadata(ctx, Base.metadata)


def ensure_current(connection: Connection) -> None:
    """Raise if the database is not at the latest revision (used when AUTO_MIGRATE=false)."""
    current, head = current_revision(connection), head_revision()
    if current != head:
        raise RuntimeError(
            f"Database schema is at revision {current or 'none'}, but this code needs {head}. "
            "Run `python -m app.manage migrate` (or `alembic upgrade head` in backend/) before starting "
            "the API, or set AUTO_MIGRATE=true."
        )
