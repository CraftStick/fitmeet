"""свои аватарки пользователей

Revision ID: c1e4a8f2b765
Revises: b9d3a07e4c18
"""
import sqlalchemy as sa
from alembic import op

revision = "c1e4a8f2b765"
down_revision = "b9d3a07e4c18"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("avatar", sa.LargeBinary(), nullable=True))
    op.add_column("users", sa.Column("avatar_mime", sa.String(20), nullable=False, server_default=""))
    op.add_column("users", sa.Column("avatar_v", sa.Integer(), nullable=False, server_default="0"))


def downgrade() -> None:
    op.drop_column("users", "avatar_v")
    op.drop_column("users", "avatar_mime")
    op.drop_column("users", "avatar")
