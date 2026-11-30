"""Initial PostGIS schema for Ortona Strade

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-11-30
"""
from alembic import op
import sqlalchemy as sa
import geoalchemy2

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis;")

    op.create_table(
        "roads",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("osm_id", sa.BigInteger(), nullable=False, unique=True),
        sa.Column("nome_via", sa.String(length=255), nullable=True),
        sa.Column("tipologia", sa.String(length=64), nullable=False),
        sa.Column("geometria", geoalchemy2.Geometry(geometry_type="LINESTRING", srid=4326), nullable=False),
        sa.Column("lunghezza_m", sa.Float(), nullable=False, server_default="0"),
        sa.Column(
            "stato_attuale",
            sa.Enum("ottimo", "discreto", "usurato", "critico", "in_lavorazione", "ripristinato", name="road_status_enum"),
            nullable=False,
            server_default="ottimo",
        ),
        sa.Column("indice_gravita", sa.Float(), nullable=False, server_default="0"),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_roads_osm_id", "roads", ["osm_id"])
    op.create_index("ix_roads_nome_via", "roads", ["nome_via"])
    op.create_index("ix_roads_tipologia", "roads", ["tipologia"])
    op.create_index("ix_roads_stato_attuale", "roads", ["stato_attuale"])
    op.execute("CREATE INDEX IF NOT EXISTS idx_roads_geometria ON roads USING GIST (geometria);")

    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("email", sa.String(length=255), nullable=False, unique=True),
        sa.Column("display_name", sa.String(length=120), nullable=True),
        sa.Column("role", sa.Enum("citizen", "admin", name="user_role_enum"), nullable=False, server_default="citizen"),
        sa.Column("is_verified", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_users_email", "users", ["email"])

    op.create_table(
        "magic_link_tokens",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("token", sa.String(length=128), nullable=False, unique=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_magic_link_tokens_email", "magic_link_tokens", ["email"])
    op.create_index("ix_magic_link_tokens_token", "magic_link_tokens", ["token"])

    op.create_table(
        "reports",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("road_id", sa.Integer(), sa.ForeignKey("roads.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("geometria", geoalchemy2.Geometry(geometry_type="POINT", srid=4326), nullable=False),
        sa.Column("original_lat", sa.Float(), nullable=False),
        sa.Column("original_lon", sa.Float(), nullable=False),
        sa.Column("snap_distance_m", sa.Float(), nullable=False, server_default="0"),
        sa.Column(
            "gravita",
            sa.Enum("buca_singola", "asfalto_dissestato", "cedimento_grave", name="report_severity_enum"),
            nullable=False,
        ),
        sa.Column("nota", sa.Text(), nullable=True),
        sa.Column("foto_url", sa.String(length=512), nullable=False),
        sa.Column("upvotes_count", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "stato",
            sa.Enum("aperta", "in_lavorazione", "risolta", name="report_status_enum"),
            nullable=False,
            server_default="aperta",
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_reports_road_id", "reports", ["road_id"])
    op.create_index("ix_reports_stato", "reports", ["stato"])
    op.execute("CREATE INDEX IF NOT EXISTS idx_reports_geometria ON reports USING GIST (geometria);")

    op.create_table(
        "report_upvotes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("report_id", sa.Integer(), sa.ForeignKey("reports.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("report_id", "user_id", name="uq_report_user_upvote"),
    )

    op.create_table(
        "work_updates",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("road_id", sa.Integer(), sa.ForeignKey("roads.id", ondelete="CASCADE"), nullable=False),
        sa.Column("admin_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column(
            "stato_nuovo",
            sa.Enum(
                "ottimo", "discreto", "usurato", "critico", "in_lavorazione", "ripristinato",
                name="road_status_enum",
                create_type=False,
            ),
            nullable=False,
        ),
        sa.Column("descrizione", sa.Text(), nullable=True),
        sa.Column("foto_prima_url", sa.String(length=512), nullable=True),
        sa.Column("foto_dopo_url", sa.String(length=512), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_work_updates_road_id", "work_updates", ["road_id"])


def downgrade() -> None:
    op.drop_table("work_updates")
    op.drop_table("report_upvotes")
    op.drop_table("reports")
    op.drop_table("magic_link_tokens")
    op.drop_table("users")
    op.drop_table("roads")
    op.execute("DROP TYPE IF EXISTS report_status_enum;")
    op.execute("DROP TYPE IF EXISTS report_severity_enum;")
    op.execute("DROP TYPE IF EXISTS user_role_enum;")
    op.execute("DROP TYPE IF EXISTS road_status_enum;")
