"""Add road competence (nazionale, regionale, provinciale, comunale, autostradale, privata_altro)

Revision ID: 0002_add_road_competence
Revises: 0001_initial_schema
Create Date: 2026-11-30
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_add_road_competence"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    competence_enum = sa.Enum(
        "nazionale",
        "regionale",
        "provinciale",
        "comunale",
        "autostradale",
        "privata_altro",
        name="road_competence_enum",
    )
    competence_enum.create(op.get_bind(), checkfirst=True)

    op.add_column(
        "roads",
        sa.Column(
            "competenza",
            competence_enum,
            nullable=False,
            server_default="comunale",
        ),
    )
    op.create_index("ix_roads_competenza", "roads", ["competenza"])


def downgrade() -> None:
    op.drop_index("ix_roads_competenza", table_name="roads")
    op.drop_column("roads", "competenza")
    op.execute("DROP TYPE IF EXISTS road_competence_enum;")
