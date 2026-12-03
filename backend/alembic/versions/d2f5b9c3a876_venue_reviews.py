"""отзывы о площадках

Revision ID: d2f5b9c3a876
Revises: c1e4a8f2b765
"""
import sqlalchemy as sa
from alembic import op

revision = "d2f5b9c3a876"
down_revision = "c1e4a8f2b765"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "venue_reviews",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("venue_id", sa.Integer(), sa.ForeignKey("venues.id"), nullable=False),
        sa.Column("author_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("stars", sa.Integer(), nullable=False),
        sa.Column("tags", sa.JSON(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("moderation_status", sa.String(12), nullable=False),
        sa.Column("reject_reason", sa.String(160), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.UniqueConstraint("venue_id", "author_id"),
    )
    op.create_index("ix_venue_reviews_venue_id", "venue_reviews", ["venue_id"])
    op.create_index("ix_venue_reviews_moderation_status", "venue_reviews", ["moderation_status"])


def downgrade() -> None:
    op.drop_table("venue_reviews")
