"""Add competenza_manuale flag to preserve admin competence overrides on re-import

Revision ID: 0003_add_competenza_manuale
Revises: 0002_add_road_competence
Create Date: 2026-11-30
"""
from alembic import op
import sqlalchemy as sa

revision = "0003_add_competenza_manuale"
down_revision = "0002_add_road_competence"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "roads",
        sa.Column(
            "competenza_manuale",
            sa.Boolean(),
            nullable=False,
            server_default="false",
        ),
    )


def downgrade() -> None:
    op.drop_column("roads", "competenza_manuale")
