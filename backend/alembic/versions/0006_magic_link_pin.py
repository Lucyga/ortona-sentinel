"""Add pin_code and failed_attempts to magic_link_tokens

Revision ID: 0006_magic_link_pin
Revises: 0005_gamification
Create Date: 2026-12-28
"""
from alembic import op
import sqlalchemy as sa

revision = "0006_magic_link_pin"
down_revision = "0005_gamification"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "magic_link_tokens",
        sa.Column("pin_code", sa.String(length=6), nullable=True),
    )
    op.add_column(
        "magic_link_tokens",
        sa.Column("failed_attempts", sa.Integer(), nullable=False, server_default="0"),
    )


def downgrade() -> None:
    op.drop_column("magic_link_tokens", "failed_attempts")
    op.drop_column("magic_link_tokens", "pin_code")
