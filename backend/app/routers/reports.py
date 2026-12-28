from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user, get_current_user_optional
from app.database import get_db
from app.gamification import recalculate_user_points
from app.models import Report, ReportSeverity, ReportStatus, ReportUpvote, Road, User
from app.privacy import process_and_save_photo
from app.schemas import GeoJSONFeature, GeoJSONFeatureCollection, ReportOut
from app.services import recalculate_road_gravity

router = APIRouter(prefix="/api/reports", tags=["Reports"])

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
SNAP_RADIUS_METERS = 25


@router.get("/geojson", response_model=GeoJSONFeatureCollection)
async def list_active_reports_geojson(db: AsyncSession = Depends(get_db)):
    """Restituisce le segnalazioni attive (aperta / in_lavorazione) in formato GeoJSON Point."""
    sql = text(
        """
        SELECT
            rep.id,
            rep.road_id,
            rep.gravita,
            rep.stato,
            rep.upvotes_count,
            rep.nota,
            rep.foto_url,
            r.nome_via,
            ST_Y(rep.geometria) AS lat,
            ST_X(rep.geometria) AS lon
        FROM reports rep
        JOIN roads r ON r.id = rep.road_id
        WHERE rep.stato IN ('aperta', 'in_lavorazione')
        ORDER BY rep.created_at DESC
        """
    )
    rows = (await db.execute(sql)).mappings().all()
    features = [
        GeoJSONFeature(
            id=row["id"],
            geometry={"type": "Point", "coordinates": [row["lon"], row["lat"]]},
            properties={
                "id": row["id"],
                "road_id": row["road_id"],
                "nome_via": row["nome_via"] or "Strada senza nome",
                "gravita": row["gravita"],
                "stato": row["stato"],
                "upvotes_count": row["upvotes_count"],
                "nota": row["nota"],
                "foto_url": row["foto_url"],
            },
        )
        for row in rows
    ]
    return GeoJSONFeatureCollection(features=features)


@router.post("", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
async def create_report(
    lat: float = Form(...),
    lon: float = Form(...),
    gravita: ReportSeverity = Form(...),
    nota: str | None = Form(default=None),
    photo: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Crea una segnalazione agganciandola (snap-to-road) alla strada più vicina entro 25m."""
    if not photo.content_type or not photo.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Il file caricato deve essere un'immagine valida.")

    raw_bytes = await photo.read()
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="L'immagine supera il limite massimo di 10 MB.")

    snap_sql = text(
        """
        SELECT
            id,
            ST_Distance(
                geometria::geography,
                ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography
            ) AS dist_m,
            ST_AsText(ST_ClosestPoint(geometria, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326))) AS snapped_wkt,
            ST_Y(ST_ClosestPoint(geometria, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326))) AS snapped_lat,
            ST_X(ST_ClosestPoint(geometria, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326))) AS snapped_lon
        FROM roads
        WHERE ST_DWithin(
            geometria::geography,
            ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography,
            :radius
        )
        ORDER BY dist_m ASC
        LIMIT 1
        """
    )
    snap_row = (
        await db.execute(snap_sql, {"lat": lat, "lon": lon, "radius": SNAP_RADIUS_METERS})
    ).mappings().first()

    if not snap_row:
        raise HTTPException(
            status_code=400,
            detail=f"Nessuna strada di Ortona trovata entro {SNAP_RADIUS_METERS} metri dalla posizione GPS.",
        )

    foto_url = process_and_save_photo(raw_bytes)

    report = Report(
        road_id=snap_row["id"],
        user_id=current_user.id if current_user else None,
        geometria=f"SRID=4326;{snap_row['snapped_wkt']}",
        original_lat=lat,
        original_lon=lon,
        snap_distance_m=float(snap_row["dist_m"]),
        gravita=gravita,
        nota=nota.strip() if nota else None,
        foto_url=foto_url,
        upvotes_count=1,
        stato=ReportStatus.aperta,
    )
    db.add(report)
    await db.flush()

    if current_user:
        db.add(ReportUpvote(report_id=report.id, user_id=current_user.id))

    road_res = await db.execute(select(Road).where(Road.id == snap_row["id"]))
    road = road_res.scalar_one()
    await recalculate_road_gravity(db, road, force_reopen=True)
    await recalculate_user_points(db, current_user.id)

    await db.commit()
    await db.refresh(report)

    return ReportOut(
        id=report.id,
        road_id=report.road_id,
        gravita=report.gravita,
        nota=report.nota,
        foto_url=report.foto_url,
        upvotes_count=report.upvotes_count,
        stato=report.stato,
        snap_distance_m=round(report.snap_distance_m, 2),
        lat=float(snap_row["snapped_lat"]),
        lon=float(snap_row["snapped_lon"]),
        created_at=report.created_at,
        user_has_upvoted=current_user is not None,
    )


@router.post("/{report_id}/upvote")
async def upvote_report(
    report_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Conferma una segnalazione esistente aumentando l'indice di gravità della strada."""
    res = await db.execute(select(Report).where(Report.id == report_id))
    report = res.scalar_one_or_none()
    if not report:
        raise HTTPException(status_code=404, detail="Segnalazione non trovata.")

    existing = await db.execute(
        select(ReportUpvote).where(
            ReportUpvote.report_id == report_id,
            ReportUpvote.user_id == current_user.id,
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Hai già confermato questa segnalazione.")

    db.add(ReportUpvote(report_id=report_id, user_id=current_user.id))
    report.upvotes_count += 1

    road_res = await db.execute(select(Road).where(Road.id == report.road_id))
    road = road_res.scalar_one()
    await recalculate_road_gravity(db, road)

    await db.flush()
    await recalculate_user_points(db, current_user.id)
    if report.user_id and report.user_id != current_user.id:
        await recalculate_user_points(db, report.user_id)

    await db.commit()
    return {
        "report_id": report.id,
        "upvotes_count": report.upvotes_count,
        "road_indice_gravita": road.indice_gravita,
        "road_stato_attuale": road.stato_attuale.value,
    }
