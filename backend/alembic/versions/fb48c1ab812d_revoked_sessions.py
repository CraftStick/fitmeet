"""Отозванные сеансы входа."""
from alembic import op
import sqlalchemy as sa

revision = "fb48c1ab812d"
down_revision = "e1c7d2f4a9b3"


def upgrade():
    op.create_table("revoked_sessions",
                    sa.Column("sid", sa.String(64), primary_key=True),
                    sa.Column("expires_at", sa.DateTime(), nullable=False))
    op.create_index("ix_revoked_sessions_expires_at", "revoked_sessions", ["expires_at"])


def downgrade():
    op.drop_table("revoked_sessions")
