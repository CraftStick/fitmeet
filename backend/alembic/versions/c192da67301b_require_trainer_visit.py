"""Вернуть анкеты без обязательной проверки в очередь модерации."""
from alembic import op

revision = "c192da67301b"
down_revision = "fb48c1ab812d"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("UPDATE trainer_profiles SET moderation_status='pending' WHERE moderation_status='published' AND NOT verified_personally")


def downgrade():
    # Возврат схемы не должен автоматически публиковать анкеты.
    pass
