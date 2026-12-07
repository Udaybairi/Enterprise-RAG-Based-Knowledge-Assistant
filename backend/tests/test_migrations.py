"""Alembic migrations: fresh databases, adoption of pre-migration databases, and the startup check.

Runs on SQLite always, and also on PostgreSQL when TEST_DATABASE_URL points at one (each test then
uses its own schema, so nothing touches the main test database's tables).
"""
from __future__ import annotations

import os
import threading
import uuid

import pytest
from sqlalchemy import create_engine, inspect, text

from app.config import get_settings
from app.database import migrate
from app.database.models import User
from app.database.session import Base, create_schema

# conftest copies TEST_DATABASE_URL into DATABASE_URL; the settings normalise postgres:// (Neon/Vercel
# style) to postgresql+psycopg://, which SQLAlchemy needs.
PG_URL = get_settings().effective_database_url if os.environ.get("TEST_DATABASE_URL", "").startswith("postgres") else ""
BACKENDS = ["sqlite"] + (["postgresql"] if PG_URL else [])


@pytest.fixture(params=BACKENDS)
def make_engine(request, tmp_path):
    """Factory for engines on one empty database (SQLite file or a fresh PostgreSQL schema)."""
    engines = []
    if request.param == "sqlite":
        url, kwargs = f"sqlite:///{tmp_path / 'm.db'}", {}
    else:
        schema = f"mig_{uuid.uuid4().hex[:8]}"
        with create_engine(PG_URL).begin() as conn:
            conn.execute(text(f"CREATE SCHEMA {schema}"))
        url, kwargs = PG_URL, {"connect_args": {"options": f"-csearch_path={schema}", "prepare_threshold": None}}

    def factory(lock_timeout: str | None = None):
        kw = kwargs
        if lock_timeout and kwargs:
            # a blocked statement errors instead of waiting forever (so a regression fails, not hangs)
            opts = kwargs["connect_args"]["options"] + f" -clock_timeout={lock_timeout}"
            kw = {"connect_args": {**kwargs["connect_args"], "options": opts}}
        e = create_engine(url, **kw)
        engines.append(e)
        return e

    yield factory
    for e in engines:
        e.dispose()
    if request.param == "postgresql":
        with create_engine(PG_URL).begin() as conn:
            conn.execute(text(f"DROP SCHEMA {schema} CASCADE"))


def _revision(engine):
    with engine.connect() as conn:
        return migrate.current_revision(conn)


def _diff(engine):
    with engine.connect() as conn:
        return migrate.schema_diff(conn)


def test_migrations_build_exactly_the_model_schema(make_engine):
    engine = make_engine()
    create_schema(engine)
    assert _revision(engine) == migrate.head_revision()
    assert _diff(engine) == []
    if engine.dialect.name == "postgresql":
        cols = {c["name"] for c in inspect(engine).get_columns("chunks")}
        assert "search_tsv" in cols


def test_database_created_before_migrations_is_adopted_without_data_loss(make_engine):
    """The live database was built by Base.metadata.create_all; the first upgrade must keep it."""
    engine = make_engine()
    with engine.begin() as conn:
        Base.metadata.create_all(conn)
        conn.execute(User.__table__.insert().values(id="u1", email="old@acme.example", full_name="Old",
                                                    hashed_password="x", role="admin", is_active=True))
    assert _revision(engine) is None

    create_schema(engine)

    assert _revision(engine) == migrate.head_revision()
    assert _diff(engine) == []
    with engine.connect() as conn:
        assert conn.execute(text("SELECT email FROM users")).scalar_one() == "old@acme.example"


def test_partially_created_database_gets_the_missing_tables(make_engine):
    engine = make_engine()
    with engine.begin() as conn:
        Base.metadata.tables["users"].create(conn)
    create_schema(engine)
    assert set(Base.metadata.tables) <= set(inspect(engine).get_table_names())
    assert _diff(engine) == []


def test_downgrade_and_upgrade_round_trip(make_engine):
    engine = make_engine()
    create_schema(engine)
    with engine.begin() as conn:
        migrate.command.downgrade(migrate.alembic_config(conn), "base")
    assert not set(Base.metadata.tables) & set(inspect(engine).get_table_names())
    create_schema(engine)
    assert _diff(engine) == []


def test_auto_migrate_off_refuses_to_start_on_an_outdated_schema(make_engine, monkeypatch):
    monkeypatch.setattr(get_settings(), "auto_migrate", False)
    engine = make_engine()
    with pytest.raises(RuntimeError, match="app.manage migrate"):
        create_schema(engine)
    monkeypatch.setattr(get_settings(), "auto_migrate", True)
    create_schema(engine)
    monkeypatch.setattr(get_settings(), "auto_migrate", False)
    create_schema(engine)  # schema is current: starts normally


def test_manage_migrate_and_db_status(make_engine, monkeypatch, capsys):
    from app import manage

    engine = make_engine()
    if engine.dialect.name != "sqlite":
        pytest.skip("the CLI builds its own engine from DATABASE_URL; covered on SQLite")
    monkeypatch.setattr(get_settings(), "database_url", str(engine.url))
    assert manage.main(["db-status"]) == 1
    assert manage.main(["migrate"]) == 0
    assert manage.main(["db-status"]) == 0
    assert "up to date" in capsys.readouterr().out


def test_concurrent_cold_starts_migrate_once(make_engine):
    """Several instances starting at once (serverless cold starts) must not race on the migration."""
    if make_engine().dialect.name != "postgresql":
        pytest.skip("PostgreSQL only: serialised by the advisory lock (SQLite is single-node)")
    engines = [make_engine(lock_timeout="10s") for _ in range(8)]
    barrier = threading.Barrier(len(engines))
    errors: list[BaseException] = []

    def start(engine):
        try:
            barrier.wait()
            create_schema(engine)
        except BaseException as exc:  # noqa: BLE001
            errors.append(exc)

    threads = [threading.Thread(target=start, args=(e,)) for e in engines]
    [t.start() for t in threads]
    [t.join() for t in threads]
    # Without the advisory lock the instances block on each other's DDL (lock timeout) or fail on pg_type.
    assert errors == []
    assert _revision(engines[0]) == migrate.head_revision()
    with engines[0].connect() as conn:
        assert conn.execute(text("SELECT count(*) FROM alembic_version")).scalar_one() == 1
