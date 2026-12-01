"""время последней активности пользователя (статус «в сети»)

Revision ID: f6a0d74b9c43
Revises: e5f9c63a8b32
"""
import sqlalchemy as sa
from alembic import op

revision = "f6a0d74b9c43"
down_revision = "e5f9c63a8b32"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("last_seen_at", sa.DateTime(), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "last_seen_at")
