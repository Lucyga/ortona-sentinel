from datetime import datetime
from typing import Any
from pydantic import BaseModel, EmailStr, Field

from app.models import ReportSeverity, ReportStatus, RoadCompetence, RoadStatus, UserRole


class UserOut(BaseModel):
    id: int
    email: EmailStr
    display_name: str | None = None
    role: UserRole
    is_verified: bool
    is_active: bool = True
    civic_points: int = 0
    leaderboard_opt_out: bool = False
    created_at: datetime | None = None

    model_config = {"from_attributes": True}


class AdminUserOut(UserOut):
    reports_count: int = 0


class AdminUserUpdateRequest(BaseModel):
    role: UserRole | None = None
    is_active: bool | None = None


class ProfileUpdateRequest(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=120)
    leaderboard_opt_out: bool | None = None


class BadgeOut(BaseModel):
    id: str
    title: str
    description: str
    unlocked: bool


class GamificationOut(BaseModel):
    civic_points: int
    level: int
    level_name: str
    next_level_name: str | None = None
    next_level_points: int | None = None
    progress_pct: int
    badges: list[BadgeOut]


class LeaderboardEntryOut(BaseModel):
    rank: int
    display_name: str
    civic_points: int
    level: int
    level_name: str
    reports_count: int


class MagicLinkRequest(BaseModel):
    email: EmailStr
    display_name: str | None = Field(default=None, max_length=120)


class MagicLinkVerifyRequest(BaseModel):
    token: str


class PinVerifyRequest(BaseModel):
    email: EmailStr
    pin: str = Field(..., min_length=6, max_length=6, pattern=r"^\d{6}$")


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ReportOut(BaseModel):
    id: int
    road_id: int
    gravita: ReportSeverity
    nota: str | None = None
    foto_url: str
    upvotes_count: int
    stato: ReportStatus
    snap_distance_m: float
    lat: float
    lon: float
    created_at: datetime
    user_has_upvoted: bool = False


class WorkUpdateOut(BaseModel):
    id: int
    road_id: int
    stato_nuovo: RoadStatus
    descrizione: str | None = None
    foto_prima_url: str | None = None
    foto_dopo_url: str | None = None
    created_at: datetime


class RoadSummaryOut(BaseModel):
    id: int
    osm_id: int
    nome_via: str | None = None
    tipologia: str
    competenza: RoadCompetence
    lunghezza_m: float
    stato_attuale: RoadStatus
    indice_gravita: float
    updated_at: datetime


class RoadDetailOut(RoadSummaryOut):
    reports: list[ReportOut]
    work_updates: list[WorkUpdateOut]


class GeoJSONFeature(BaseModel):
    type: str = "Feature"
    id: int
    geometry: dict[str, Any]
    properties: dict[str, Any]


class GeoJSONFeatureCollection(BaseModel):
    type: str = "FeatureCollection"
    features: list[GeoJSONFeature]


class BeforeAfterItem(BaseModel):
    id: int
    road_id: int
    nome_via: str | None = None
    descrizione: str | None = None
    foto_prima_url: str
    foto_dopo_url: str
    created_at: datetime


class StatsOut(BaseModel):
    km_monitorati: float
    strade_totali: int
    segnalazioni_attive: int
    tratti_ripristinati: int
    tratti_in_lavorazione: int
    tratti_critici: int
    before_after_gallery: list[BeforeAfterItem]
