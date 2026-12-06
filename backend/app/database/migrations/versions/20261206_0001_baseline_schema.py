"""Baseline schema: every table as of the switch from create_all to Alembic.

Revision ID: 0001
Revises:
Create Date: 2026-12-06
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    # Databases created before migrations existed (by Base.metadata.create_all) already have some or
    # all of these tables. Create only what is missing, exactly as create_all did, so the first
    # upgrade adopts them without data loss.
    existing = set(sa.inspect(bind).get_table_names())

    if "app_flags" not in existing:
        op.create_table(
            "app_flags",
            sa.Column("key", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("key"),
        )
    if "audit_logs" not in existing:
        op.create_table(
            "audit_logs",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("user_id", sa.String(length=32), nullable=True),
            sa.Column("action", sa.String(length=64), nullable=False),
            sa.Column("resource_type", sa.String(length=32), nullable=True),
            sa.Column("resource_id", sa.String(length=64), nullable=True),
            sa.Column("details", sa.JSON(), nullable=False),
            sa.Column("ip_address", sa.String(length=64), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(
            op.f("ix_audit_logs_action"), "audit_logs", ["action"], unique=False
        )
        op.create_index(
            op.f("ix_audit_logs_created_at"), "audit_logs", ["created_at"], unique=False
        )
        op.create_index(
            op.f("ix_audit_logs_user_id"), "audit_logs", ["user_id"], unique=False
        )
    if "embedding_cache" not in existing:
        op.create_table(
            "embedding_cache",
            sa.Column("content_hash", sa.String(length=64), nullable=False),
            sa.Column("model", sa.String(length=128), nullable=False),
            sa.Column("dimension", sa.Integer(), nullable=False),
            sa.Column("vector", sa.LargeBinary(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("content_hash", "model"),
        )
    if "evaluation_runs" not in existing:
        op.create_table(
            "evaluation_runs",
            sa.Column("id", sa.String(length=32), nullable=False),
            sa.Column("created_by", sa.String(length=32), nullable=True),
            sa.Column("status", sa.String(length=20), nullable=False),
            sa.Column("config", sa.JSON(), nullable=False),
            sa.Column("results", sa.JSON(), nullable=False),
            sa.Column("error_message", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
            sa.PrimaryKeyConstraint("id"),
        )
    if "users" not in existing:
        op.create_table(
            "users",
            sa.Column("id", sa.String(length=32), nullable=False),
            sa.Column("email", sa.String(length=320), nullable=False),
            sa.Column("full_name", sa.String(length=200), nullable=False),
            sa.Column("hashed_password", sa.String(length=200), nullable=False),
            sa.Column("role", sa.String(length=20), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(op.f("ix_users_email"), "users", ["email"], unique=True)
    if "collections" not in existing:
        op.create_table(
            "collections",
            sa.Column("id", sa.String(length=32), nullable=False),
            sa.Column("name", sa.String(length=120), nullable=False),
            sa.Column("description", sa.Text(), nullable=False),
            sa.Column("owner_id", sa.String(length=32), nullable=False),
            sa.Column("visibility", sa.String(length=20), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("owner_id", "name", name="uq_collection_owner_name"),
        )
        op.create_index(
            op.f("ix_collections_owner_id"), "collections", ["owner_id"], unique=False
        )
    if "conversations" not in existing:
        op.create_table(
            "conversations",
            sa.Column("id", sa.String(length=32), nullable=False),
            sa.Column("user_id", sa.String(length=32), nullable=False),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("collection_ids", sa.JSON(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(
            op.f("ix_conversations_updated_at"),
            "conversations",
            ["updated_at"],
            unique=False,
        )
        op.create_index(
            op.f("ix_conversations_user_id"), "conversations", ["user_id"], unique=False
        )
    if "documents" not in existing:
        op.create_table(
            "documents",
            sa.Column("id", sa.String(length=32), nullable=False),
            sa.Column("collection_id", sa.String(length=32), nullable=False),
            sa.Column("owner_id", sa.String(length=32), nullable=False),
            sa.Column("filename", sa.String(length=255), nullable=False),
            sa.Column("stored_path", sa.String(length=1024), nullable=False),
            sa.Column("file_type", sa.String(length=16), nullable=False),
            sa.Column("mime_type", sa.String(length=128), nullable=False),
            sa.Column("size_bytes", sa.Integer(), nullable=False),
            sa.Column("content_hash", sa.String(length=64), nullable=False),
            sa.Column("status", sa.String(length=20), nullable=False),
            sa.Column("error_message", sa.Text(), nullable=True),
            sa.Column("page_count", sa.Integer(), nullable=False),
            sa.Column("chunk_count", sa.Integer(), nullable=False),
            sa.Column("chunking_strategy", sa.String(length=32), nullable=True),
            sa.Column("embedding_model", sa.String(length=128), nullable=True),
            sa.Column("vector_store", sa.String(length=32), nullable=True),
            sa.Column("metadata", sa.JSON(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("processed_at", sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(
                ["collection_id"], ["collections.id"], ondelete="CASCADE"
            ),
            sa.ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(
            op.f("ix_documents_collection_id"),
            "documents",
            ["collection_id"],
            unique=False,
        )
        op.create_index(
            op.f("ix_documents_content_hash"),
            "documents",
            ["content_hash"],
            unique=False,
        )
        op.create_index(
            op.f("ix_documents_owner_id"), "documents", ["owner_id"], unique=False
        )
        op.create_index(
            op.f("ix_documents_status"), "documents", ["status"], unique=False
        )
    if "messages" not in existing:
        op.create_table(
            "messages",
            sa.Column("id", sa.String(length=32), nullable=False),
            sa.Column("conversation_id", sa.String(length=32), nullable=False),
            sa.Column("role", sa.String(length=16), nullable=False),
            sa.Column("content", sa.Text(), nullable=False),
            sa.Column("citations", sa.JSON(), nullable=False),
            sa.Column("metadata", sa.JSON(), nullable=False),
            sa.Column("feedback", sa.Integer(), nullable=False),
            sa.Column("feedback_comment", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(
                ["conversation_id"], ["conversations.id"], ondelete="CASCADE"
            ),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(
            op.f("ix_messages_conversation_id"),
            "messages",
            ["conversation_id"],
            unique=False,
        )
    if "chunks" not in existing:
        op.create_table(
            "chunks",
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("document_id", sa.String(length=32), nullable=False),
            sa.Column("collection_id", sa.String(length=32), nullable=False),
            sa.Column("chunk_index", sa.Integer(), nullable=False),
            sa.Column("text", sa.Text(), nullable=False),
            sa.Column("content_hash", sa.String(length=64), nullable=False),
            sa.Column("page_number", sa.Integer(), nullable=True),
            sa.Column("section", sa.String(length=512), nullable=True),
            sa.Column("token_count", sa.Integer(), nullable=False),
            sa.Column("metadata", sa.JSON(), nullable=False),
            sa.ForeignKeyConstraint(
                ["document_id"], ["documents.id"], ondelete="CASCADE"
            ),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(
            "ix_chunks_collection_doc",
            "chunks",
            ["collection_id", "document_id"],
            unique=False,
        )
        op.create_index(
            op.f("ix_chunks_collection_id"), "chunks", ["collection_id"], unique=False
        )
        op.create_index(
            op.f("ix_chunks_content_hash"), "chunks", ["content_hash"], unique=False
        )
        op.create_index(
            op.f("ix_chunks_document_id"), "chunks", ["document_id"], unique=False
        )
    if "document_files" not in existing:
        op.create_table(
            "document_files",
            sa.Column("document_id", sa.String(length=32), nullable=False),
            sa.Column("data", sa.LargeBinary(), nullable=False),
            sa.ForeignKeyConstraint(
                ["document_id"], ["documents.id"], ondelete="CASCADE"
            ),
            sa.PrimaryKeyConstraint("document_id"),
        )
    if "processing_logs" not in existing:
        op.create_table(
            "processing_logs",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("document_id", sa.String(length=32), nullable=False),
            sa.Column("level", sa.String(length=10), nullable=False),
            sa.Column("stage", sa.String(length=40), nullable=False),
            sa.Column("message", sa.Text(), nullable=False),
            sa.Column("duration_ms", sa.Float(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(
                ["document_id"], ["documents.id"], ondelete="CASCADE"
            ),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(
            op.f("ix_processing_logs_created_at"),
            "processing_logs",
            ["created_at"],
            unique=False,
        )
        op.create_index(
            op.f("ix_processing_logs_document_id"),
            "processing_logs",
            ["document_id"],
            unique=False,
        )

    if bind.dialect.name == "postgresql":
        # Full-text search for hybrid retrieval (app/retrieval/pg_hybrid.py). PostgreSQL only, so it is
        # not in the ORM model; env.py tells autogenerate to ignore it.
        op.execute(
            "ALTER TABLE chunks ADD COLUMN IF NOT EXISTS search_tsv tsvector GENERATED ALWAYS AS "
            "(to_tsvector('english', coalesce(section, '') || ' ' || text)) STORED"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_chunks_search_tsv ON chunks USING GIN (search_tsv)"
        )


def downgrade() -> None:
    # Drops every application table. The pgvector table is not managed by migrations.
    op.execute("DROP INDEX IF EXISTS ix_chunks_search_tsv")
    op.drop_index(op.f("ix_processing_logs_document_id"), table_name="processing_logs")
    op.drop_index(op.f("ix_processing_logs_created_at"), table_name="processing_logs")
    op.drop_table("processing_logs")
    op.drop_table("document_files")
    op.drop_index(op.f("ix_chunks_document_id"), table_name="chunks")
    op.drop_index(op.f("ix_chunks_content_hash"), table_name="chunks")
    op.drop_index(op.f("ix_chunks_collection_id"), table_name="chunks")
    op.drop_index("ix_chunks_collection_doc", table_name="chunks")
    op.drop_table("chunks")
    op.drop_index(op.f("ix_messages_conversation_id"), table_name="messages")
    op.drop_table("messages")
    op.drop_index(op.f("ix_documents_status"), table_name="documents")
    op.drop_index(op.f("ix_documents_owner_id"), table_name="documents")
    op.drop_index(op.f("ix_documents_content_hash"), table_name="documents")
    op.drop_index(op.f("ix_documents_collection_id"), table_name="documents")
    op.drop_table("documents")
    op.drop_index(op.f("ix_conversations_user_id"), table_name="conversations")
    op.drop_index(op.f("ix_conversations_updated_at"), table_name="conversations")
    op.drop_table("conversations")
    op.drop_index(op.f("ix_collections_owner_id"), table_name="collections")
    op.drop_table("collections")
    op.drop_index(op.f("ix_users_email"), table_name="users")
    op.drop_table("users")
    op.drop_table("evaluation_runs")
    op.drop_table("embedding_cache")
    op.drop_index(op.f("ix_audit_logs_user_id"), table_name="audit_logs")
    op.drop_index(op.f("ix_audit_logs_created_at"), table_name="audit_logs")
    op.drop_index(op.f("ix_audit_logs_action"), table_name="audit_logs")
    op.drop_table("audit_logs")
    op.drop_table("app_flags")
