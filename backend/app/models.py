import enum
from datetime import datetime, timezone
from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from geoalchemy2 import Geometry

from app.database import Base


class RoadStatus(str, enum.Enum):
    ottimo = "ottimo"
    discreto = "discreto"
    usurato = "usurato"
    critico = "critico"
    in_lavorazione = "in_lavorazione"
    ripristinato = "ripristinato"


class RoadCompetence(str, enum.Enum):
    nazionale = "nazionale"
    regionale = "regionale"
    provinciale = "provinciale"
    comunale = "comunale"
    autostradale = "autostradale"
    privata_altro = "privata_altro"


class ReportSeverity(str, enum.Enum):
    buca_singola = "buca_singola"
    asfalto_dissestato = "asfalto_dissestato"
    cedimento_grave = "cedimento_grave"


class ReportStatus(str, enum.Enum):
    aperta = "aperta"
    in_lavorazione = "in_lavorazione"
    risolta = "risolta"


class UserRole(str, enum.Enum):
    citizen = "citizen"
    moderator = "moderator"
    admin = "admin"


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Road(Base):
    __tablename__ = "roads"

    id = Column(Integer, primary_key=True, index=True)
    osm_id = Column(BigInteger, unique=True, nullable=False, index=True)
    nome_via = Column(String(255), nullable=True, index=True)
    tipologia = Column(String(64), nullable=False, index=True)
    competenza = Column(
        Enum(RoadCompetence, name="road_competence_enum"),
        nullable=False,
        default=RoadCompetence.comunale,
        index=True,
    )
    competenza_manuale = Column(Boolean, nullable=False, default=False)
    geometria = Column(Geometry(geometry_type="LINESTRING", srid=4326), nullable=False)
    lunghezza_m = Column(Float, nullable=False, default=0.0)
    stato_attuale = Column(
        Enum(RoadStatus, name="road_status_enum"),
        nullable=False,
        default=RoadStatus.ottimo,
        index=True,
    )
    indice_gravita = Column(Float, nullable=False, default=0.0)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    reports = relationship("Report", back_populates="road", cascade="all, delete-orphan")
    work_updates = relationship("WorkUpdate", back_populates="road", cascade="all, delete-orphan")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    display_name = Column(String(120), nullable=True)
    role = Column(Enum(UserRole, name="user_role_enum"), nullable=False, default=UserRole.citizen)
    is_verified = Column(Boolean, nullable=False, default=False)
    is_active = Column(Boolean, nullable=False, default=True)
    civic_points = Column(Integer, nullable=False, default=0)
    leaderboard_opt_out = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    reports = relationship("Report", back_populates="user")


class MagicLinkToken(Base):
    __tablename__ = "magic_link_tokens"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), nullable=False, index=True)
    display_name = Column(String(120), nullable=True)
    token = Column(String(128), unique=True, nullable=False, index=True)
    pin_code = Column(String(6), nullable=True)
    failed_attempts = Column(Integer, nullable=False, default=0)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True)
    road_id = Column(Integer, ForeignKey("roads.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    geometria = Column(Geometry(geometry_type="POINT", srid=4326), nullable=False)
    original_lat = Column(Float, nullable=False)
    original_lon = Column(Float, nullable=False)
    snap_distance_m = Column(Float, nullable=False, default=0.0)
    gravita = Column(Enum(ReportSeverity, name="report_severity_enum"), nullable=False)
    nota = Column(Text, nullable=True)
    foto_url = Column(String(512), nullable=False)
    upvotes_count = Column(Integer, nullable=False, default=1)
    stato = Column(
        Enum(ReportStatus, name="report_status_enum"),
        nullable=False,
        default=ReportStatus.aperta,
        index=True,
    )
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    road = relationship("Road", back_populates="reports")
    user = relationship("User", back_populates="reports")
    upvotes = relationship("ReportUpvote", back_populates="report", cascade="all, delete-orphan")


class ReportUpvote(Base):
    __tablename__ = "report_upvotes"
    __table_args__ = (UniqueConstraint("report_id", "user_id", name="uq_report_user_upvote"),)

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("reports.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    report = relationship("Report", back_populates="upvotes")


class WorkUpdate(Base):
    __tablename__ = "work_updates"

    id = Column(Integer, primary_key=True, index=True)
    road_id = Column(Integer, ForeignKey("roads.id", ondelete="CASCADE"), nullable=False, index=True)
    admin_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    stato_nuovo = Column(Enum(RoadStatus, name="road_status_enum", create_type=False), nullable=False)
    descrizione = Column(Text, nullable=True)
    foto_prima_url = Column(String(512), nullable=True)
    foto_dopo_url = Column(String(512), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    road = relationship("Road", back_populates="work_updates")
