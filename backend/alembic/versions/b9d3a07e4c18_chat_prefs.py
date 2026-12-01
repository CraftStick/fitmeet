"""закрепление и удаление чатов, удаление сообщений у себя и у всех

Revision ID: b9d3a07e4c18
Revises: a7b1e85c0d54
"""
import sqlalchemy as sa
from alembic import op

revision = "b9d3a07e4c18"
down_revision = "a7b1e85c0d54"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "chat_prefs",
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), primary_key=True),
        sa.Column("conversation_id", sa.Integer(), sa.ForeignKey("conversations.id"), primary_key=True),
        sa.Column("pinned", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("cleared_upto", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column("messages", sa.Column("deleted_all", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("messages", sa.Column("hidden_for", sa.JSON(), nullable=False, server_default="[]"))


def downgrade() -> None:
    op.drop_column("messages", "hidden_for")
    op.drop_column("messages", "deleted_all")
    op.drop_table("chat_prefs")
