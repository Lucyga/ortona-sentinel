"""Add moderator role, user is_active flag, and magic_link display_name

Revision ID: 0004_auth_roles_and_active
Revises: 0003_add_competenza_manuale
Create Date: 2026-12-28
"""
from alembic import op
import sqlalchemy as sa

revision = "0004_auth_roles_and_active"
down_revision = "0003_add_competenza_manuale"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TYPE user_role_enum ADD VALUE IF NOT EXISTS 'moderator';")
    op.add_column(
        "users",
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
    )
    op.add_column(
        "magic_link_tokens",
        sa.Column("display_name", sa.String(length=120), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("magic_link_tokens", "display_name")
    op.drop_column("users", "is_active")
