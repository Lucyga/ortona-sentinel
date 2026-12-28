"""Add civic_points and leaderboard_opt_out to users

Revision ID: 0005_gamification
Revises: 0004_auth_roles_and_active
Create Date: 2026-12-28
"""
from alembic import op
import sqlalchemy as sa

revision = "0005_gamification"
down_revision = "0004_auth_roles_and_active"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("civic_points", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "users",
        sa.Column("leaderboard_opt_out", sa.Boolean(), nullable=False, server_default="false"),
    )
    op.create_index("ix_users_civic_points", "users", ["civic_points"])


def downgrade() -> None:
    op.drop_index("ix_users_civic_points", table_name="users")
    op.drop_column("users", "leaderboard_opt_out")
    op.drop_column("users", "civic_points")
