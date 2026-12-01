"""предпочтения тренера, пол и уровень спортсмена, чат

Revision ID: d4e8b52f7a21
Revises: c7d2a41e9b10
"""
import sqlalchemy as sa
from alembic import op

revision = "d4e8b52f7a21"
down_revision = "c7d2a41e9b10"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("gender", sa.String(10), nullable=True))
    op.add_column("users", sa.Column("level", sa.String(12), nullable=True))
    op.add_column("trainer_profiles", sa.Column("places", sa.JSON(), nullable=False, server_default=sa.text("""'["indoor", "outdoor"]'""")))
    op.add_column("trainer_profiles", sa.Column("client_gender", sa.String(8), nullable=False, server_default="any"))
    op.add_column("trainer_profiles", sa.Column("levels", sa.JSON(), nullable=False, server_default=sa.text("""'["beginner", "intermediate", "advanced"]'""")))
    op.create_table(
        "conversations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_lo", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("user_hi", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.UniqueConstraint("user_lo", "user_hi"),
    )
    op.create_index("ix_conversations_user_lo", "conversations", ["user_lo"])
    op.create_index("ix_conversations_user_hi", "conversations", ["user_hi"])
    op.create_table(
        "messages",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("conversation_id", sa.Integer(), sa.ForeignKey("conversations.id"), nullable=False),
        sa.Column("sender_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("text", sa.String(1000), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("read_at", sa.DateTime(), nullable=True),
    )
    op.create_index("ix_messages_conversation_id", "messages", ["conversation_id"])


def downgrade() -> None:
    op.drop_table("messages")
    op.drop_table("conversations")
    with op.batch_alter_table("trainer_profiles") as b:
        b.drop_column("levels")
        b.drop_column("client_gender")
        b.drop_column("places")
    with op.batch_alter_table("users") as b:
        b.drop_column("level")
        b.drop_column("gender")
