from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_admin
from app.database import get_db
from app.models import Report, ReportStatus, Road, RoadCompetence, RoadStatus, User, WorkUpdate
from app.privacy import process_and_save_photo
from app.schemas import WorkUpdateOut

router = APIRouter(prefix="/api/admin", tags=["Admin"])


@router.patch("/roads/{road_id}/status", response_model=WorkUpdateOut)
async def update_road_work_status(
    road_id: int,
    stato_nuovo: RoadStatus = Form(...),
    competenza: RoadCompetence | None = Form(default=None),
    descrizione: str | None = Form(default=None),
    foto_prima: UploadFile | None = File(default=None),
    foto_dopo: UploadFile | None = File(default=None),
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(get_current_admin),
):
    """Aggiorna lo stato lavori (e opzionalmente la competenza) di una strada."""
    res = await db.execute(select(Road).where(Road.id == road_id))
    road = res.scalar_one_or_none()
    if not road:
        raise HTTPException(status_code=404, detail="Strada non trovata.")

    if competenza is not None and competenza != road.competenza:
        road.competenza = competenza
        road.competenza_manuale = True

    foto_prima_url: str | None = None
    if foto_prima is not None:
        foto_prima_url = process_and_save_photo(await foto_prima.read())
    else:
        latest_rep = await db.execute(
            select(Report)
            .where(Report.road_id == road_id)
            .order_by(Report.created_at.desc())
            .limit(1)
        )
        rep = latest_rep.scalar_one_or_none()
        if rep:
            foto_prima_url = rep.foto_url

    foto_dopo_url: str | None = None
    if foto_dopo is not None:
        foto_dopo_url = process_and_save_photo(await foto_dopo.read())

    road.stato_attuale = stato_nuovo

    if stato_nuovo in (RoadStatus.ripristinato, RoadStatus.ottimo):
        road.indice_gravita = 0.0
        reps = (
            await db.execute(
                select(Report).where(
                    Report.road_id == road_id,
                    Report.stato != ReportStatus.risolta,
                )
            )
        ).scalars().all()
        for r in reps:
            r.stato = ReportStatus.risolta
    elif stato_nuovo == RoadStatus.in_lavorazione:
        reps = (
            await db.execute(
                select(Report).where(
                    Report.road_id == road_id,
                    Report.stato == ReportStatus.aperta,
                )
            )
        ).scalars().all()
        for r in reps:
            r.stato = ReportStatus.in_lavorazione

    wu = WorkUpdate(
        road_id=road.id,
        admin_id=admin_user.id,
        stato_nuovo=stato_nuovo,
        descrizione=descrizione.strip() if descrizione else None,
        foto_prima_url=foto_prima_url,
        foto_dopo_url=foto_dopo_url,
    )
    db.add(wu)
    await db.commit()
    await db.refresh(wu)

    return WorkUpdateOut(
        id=wu.id,
        road_id=wu.road_id,
        stato_nuovo=wu.stato_nuovo,
        descrizione=wu.descrizione,
        foto_prima_url=wu.foto_prima_url,
        foto_dopo_url=wu.foto_dopo_url,
        created_at=wu.created_at,
    )
