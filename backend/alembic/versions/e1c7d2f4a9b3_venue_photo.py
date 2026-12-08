"""фото площадок

Revision ID: e1c7d2f4a9b3
Revises: f4b7d1e5c098
"""
import sqlalchemy as sa
from alembic import op

revision = "e1c7d2f4a9b3"
down_revision = "f4b7d1e5c098"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("venues", sa.Column("photo", sa.LargeBinary(), nullable=True))
    op.add_column("venues", sa.Column("photo_mime", sa.String(20), nullable=False, server_default=""))
    op.add_column("venues", sa.Column("photo_v", sa.Integer(), nullable=False, server_default="0"))


def downgrade() -> None:
    op.drop_column("venues", "photo_v")
    op.drop_column("venues", "photo_mime")
    op.drop_column("venues", "photo")
