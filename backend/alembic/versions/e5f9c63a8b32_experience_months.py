"""опыт тренера в месяцах

Revision ID: e5f9c63a8b32
Revises: d4e8b52f7a21
"""
import sqlalchemy as sa
from alembic import op

revision = "e5f9c63a8b32"
down_revision = "d4e8b52f7a21"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("trainer_profiles", sa.Column("experience_months", sa.Integer(), nullable=False, server_default="0"))
    op.execute("UPDATE trainer_profiles SET experience_months = experience_years * 12")


def downgrade() -> None:
    op.drop_column("trainer_profiles", "experience_months")
