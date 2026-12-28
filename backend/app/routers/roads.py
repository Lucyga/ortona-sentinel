import json
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user_optional
from app.database import get_db
from app.models import (
    Report,
    ReportStatus,
    ReportUpvote,
    Road,
    RoadCompetence,
    RoadStatus,
    User,
    WorkUpdate,
)
from app.schemas import GeoJSONFeature, GeoJSONFeatureCollection, ReportOut, RoadDetailOut, WorkUpdateOut

router = APIRouter(prefix="/api/roads", tags=["Roads"])


@router.get("", response_model=GeoJSONFeatureCollection)
async def list_roads_geojson(
    stato: RoadStatus | None = Query(default=None),
    competenza: RoadCompetence | None = Query(default=None),
    q: str | None = Query(default=None, min_length=2),
    db: AsyncSession = Depends(get_db),
):
    """Restituisce tutte le strade di Ortona in formato GeoJSON FeatureCollection."""
    filters = []
    params: dict = {}

    if stato is not None:
        filters.append("r.stato_attuale = :stato")
        params["stato"] = stato.value
    if competenza is not None:
        filters.append("r.competenza = :competenza")
        params["competenza"] = competenza.value
    if q:
        filters.append("r.nome_via ILIKE :q")
        params["q"] = f"%{q.strip()}%"

    where_clause = f"WHERE {' AND '.join(filters)}" if filters else ""

    sql = text(
        f"""
        SELECT
            r.id,
            r.osm_id,
            r.nome_via,
            r.tipologia,
            r.competenza,
            r.lunghezza_m,
            r.stato_attuale,
            r.indice_gravita,
            ST_AsGeoJSON(r.geometria) AS geojson,
            COUNT(rep.id) FILTER (WHERE rep.stato IN ('aperta', 'in_lavorazione')) AS active_reports_count
        FROM roads r
        LEFT JOIN reports rep ON rep.road_id = r.id
        {where_clause}
        GROUP BY r.id
        ORDER BY r.indice_gravita DESC, r.id ASC
        """
    )

    result = await db.execute(sql, params)
    features = []
    for row in result.mappings():
        features.append(
            GeoJSONFeature(
                id=row["id"],
                geometry=json.loads(row["geojson"]),
                properties={
                    "id": row["id"],
                    "osm_id": row["osm_id"],
                    "nome_via": row["nome_via"] or "Strada senza nome",
                    "tipologia": row["tipologia"],
                    "competenza": row["competenza"],
                    "lunghezza_m": round(row["lunghezza_m"], 1),
                    "stato_attuale": row["stato_attuale"],
                    "indice_gravita": row["indice_gravita"],
                    "active_reports_count": row["active_reports_count"],
                },
            )
        )

    return GeoJSONFeatureCollection(features=features)


@router.get("/snap")
async def snap_preview(
    lat: float = Query(...),
    lon: float = Query(...),
    db: AsyncSession = Depends(get_db),
):
    """Anteprima snap-to-road entro 25m e controllo segnalazioni aperte entro 15m."""
    snap_sql = text(
        """
        SELECT
            id,
            nome_via,
            competenza,
            stato_attuale,
            ST_Distance(
                geometria::geography,
                ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography
            ) AS dist_m,
            ST_Y(ST_ClosestPoint(geometria, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326))) AS snapped_lat,
            ST_X(ST_ClosestPoint(geometria, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326))) AS snapped_lon
        FROM roads
        WHERE ST_DWithin(
            geometria::geography,
            ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography,
            25
        )
        ORDER BY dist_m ASC
        LIMIT 1
        """
    )
    road_row = (await db.execute(snap_sql, {"lat": lat, "lon": lon})).mappings().first()

    if not road_row:
        return {"snapped": False, "road": None, "nearby_reports": []}

    nearby_sql = text(
        """
        SELECT
            id,
            road_id,
            gravita,
            nota,
            foto_url,
            upvotes_count,
            ST_Distance(
                geometria::geography,
                ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography
            ) AS dist_m
        FROM reports
        WHERE stato IN ('aperta', 'in_lavorazione')
          AND ST_DWithin(
              geometria::geography,
              ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography,
              15
          )
        ORDER BY dist_m ASC
        LIMIT 3
        """
    )
    nearby_rows = (await db.execute(nearby_sql, {"lat": lat, "lon": lon})).mappings().all()

    return {
        "snapped": True,
        "road": {
            "id": road_row["id"],
            "nome_via": road_row["nome_via"] or "Strada senza nome",
            "competenza": road_row["competenza"],
            "stato_attuale": road_row["stato_attuale"],
            "dist_m": round(float(road_row["dist_m"]), 1),
            "snapped_lat": float(road_row["snapped_lat"]),
            "snapped_lon": float(road_row["snapped_lon"]),
        },
        "nearby_reports": [
            {
                "id": r["id"],
                "road_id": r["road_id"],
                "gravita": r["gravita"],
                "nota": r["nota"],
                "foto_url": r["foto_url"],
                "upvotes_count": r["upvotes_count"],
                "dist_m": round(float(r["dist_m"]), 1),
            }
            for r in nearby_rows
        ],
    }


@router.get("/{road_id}", response_model=RoadDetailOut)
async def get_road_detail(
    road_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User | None = Depends(get_current_user_optional),
):
    res = await db.execute(select(Road).where(Road.id == road_id))
    road = res.scalar_one_or_none()
    if not road:
        raise HTTPException(status_code=404, detail="Tratto stradale non trovato.")

    rep_sql = text(
        """
        SELECT
            id, road_id, gravita, nota, foto_url, upvotes_count, stato, snap_distance_m,
            ST_Y(geometria) AS lat,
            ST_X(geometria) AS lon,
            created_at
        FROM reports
        WHERE road_id = :road_id
        ORDER BY created_at DESC
        """
    )
    rep_rows = (await db.execute(rep_sql, {"road_id": road_id})).mappings().all()

    upvoted_ids: set[int] = set()
    if current_user and rep_rows:
        report_ids = [r["id"] for r in rep_rows]
        up_res = await db.execute(
            select(ReportUpvote.report_id).where(
                ReportUpvote.user_id == current_user.id,
                ReportUpvote.report_id.in_(report_ids),
            )
        )
        upvoted_ids = set(up_res.scalars().all())

    reports_out = [
        ReportOut(
            id=r["id"],
            road_id=r["road_id"],
            gravita=r["gravita"],
            nota=r["nota"],
            foto_url=r["foto_url"],
            upvotes_count=r["upvotes_count"],
            stato=r["stato"],
            snap_distance_m=round(r["snap_distance_m"], 2),
            lat=r["lat"],
            lon=r["lon"],
            created_at=r["created_at"],
            user_has_upvoted=r["id"] in upvoted_ids,
        )
        for r in rep_rows
    ]

    wu_res = await db.execute(
        select(WorkUpdate)
        .where(WorkUpdate.road_id == road_id)
        .order_by(WorkUpdate.created_at.desc())
    )
    work_updates_out = [
        WorkUpdateOut(
            id=w.id,
            road_id=w.road_id,
            stato_nuovo=w.stato_nuovo,
            descrizione=w.descrizione,
            foto_prima_url=w.foto_prima_url,
            foto_dopo_url=w.foto_dopo_url,
            created_at=w.created_at,
        )
        for w in wu_res.scalars().all()
    ]

    return RoadDetailOut(
        id=road.id,
        osm_id=road.osm_id,
        nome_via=road.nome_via or "Strada senza nome",
        tipologia=road.tipologia,
        competenza=road.competenza,
        lunghezza_m=round(road.lunghezza_m, 1),
        stato_attuale=road.stato_attuale,
        indice_gravita=road.indice_gravita,
        updated_at=road.updated_at,
        reports=reports_out,
        work_updates=work_updates_out,
    )
