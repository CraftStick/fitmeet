"""импорт площадок из OSM и заявки владельцев

Revision ID: c7d2a41e9b10
Revises: b3c1f0a9d2e4
"""
import sqlalchemy as sa
from alembic import op

revision = "c7d2a41e9b10"
down_revision = "b3c1f0a9d2e4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("venues") as b:
        b.add_column(sa.Column("source", sa.String(10), nullable=False, server_default="user"))
        b.add_column(sa.Column("osm_id", sa.String(32), nullable=True))
        b.add_column(sa.Column("price_known", sa.Boolean(), nullable=False, server_default=sa.true()))
        b.alter_column("submitted_by", existing_type=sa.Integer(), nullable=True)
        b.create_unique_constraint("uq_venues_osm_id", ["osm_id"])
    op.create_table(
        "osm_tiles",
        sa.Column("key", sa.String(24), primary_key=True),
        sa.Column("fetched_at", sa.DateTime(), nullable=False),
        sa.Column("count", sa.Integer(), nullable=False),
    )
    op.create_table(
        "venue_claims",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("venue_id", sa.Integer(), sa.ForeignKey("venues.id"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("note", sa.String(300), nullable=False),
        sa.Column("status", sa.String(10), nullable=False),
        sa.Column("reject_reason", sa.String(160), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_venue_claims_venue_id", "venue_claims", ["venue_id"])
    op.create_index("ix_venue_claims_status", "venue_claims", ["status"])


def downgrade() -> None:
    op.drop_table("venue_claims")
    op.drop_table("osm_tiles")
    with op.batch_alter_table("venues") as b:
        b.drop_constraint("uq_venues_osm_id", type_="unique")
        b.drop_column("price_known")
        b.drop_column("osm_id")
        b.drop_column("source")
