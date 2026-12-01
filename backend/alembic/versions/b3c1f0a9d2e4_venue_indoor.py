"""venues.indoor: зал или улица

Revision ID: b3c1f0a9d2e4
Revises: da7f61768bd2
"""
import sqlalchemy as sa
from alembic import op

revision = "b3c1f0a9d2e4"
down_revision = "da7f61768bd2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("venues", sa.Column("indoor", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.execute("UPDATE venues SET indoor = true WHERE type = 'fitness_center'")


def downgrade() -> None:
    op.drop_column("venues", "indoor")
