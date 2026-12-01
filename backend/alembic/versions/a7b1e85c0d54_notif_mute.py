"""какие группы сообщений отключены в каналах уведомлений

Revision ID: a7b1e85c0d54
Revises: f6a0d74b9c43
"""
import sqlalchemy as sa
from alembic import op

revision = "a7b1e85c0d54"
down_revision = "f6a0d74b9c43"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("notif_mute", sa.JSON(), nullable=False, server_default="{}"))


def downgrade() -> None:
    op.drop_column("users", "notif_mute")
