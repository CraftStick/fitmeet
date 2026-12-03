"""часовой пояс расписания тренера

Revision ID: e3a6c0d4b987
Revises: d2f5b9c3a876
"""
import sqlalchemy as sa
from alembic import op

revision = "e3a6c0d4b987"
down_revision = "d2f5b9c3a876"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("trainer_profiles", sa.Column("tz", sa.String(40), nullable=False, server_default="Europe/Berlin"))


def downgrade() -> None:
    op.drop_column("trainer_profiles", "tz")
