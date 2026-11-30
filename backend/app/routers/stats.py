from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Report, ReportStatus, Road, RoadStatus, WorkUpdate
from app.schemas import BeforeAfterItem, StatsOut

router = APIRouter(prefix="/api/stats", tags=["Stats"])


@router.get("", response_model=StatsOut)
async def get_stats(db: AsyncSession = Depends(get_db)):
    road_stats = (
        await db.execute(
            select(
                func.count(Road.id),
                func.coalesce(func.sum(Road.lunghezza_m), 0.0),
                func.count(Road.id).filter(Road.stato_attuale == RoadStatus.ripristinato),
                func.count(Road.id).filter(Road.stato_attuale == RoadStatus.in_lavorazione),
                func.count(Road.id).filter(Road.stato_attuale == RoadStatus.critico),
            )
        )
    ).one()

    active_reports = (
        await db.execute(
            select(func.count(Report.id)).where(
                Report.stato.in_([ReportStatus.aperta, ReportStatus.in_lavorazione])
            )
        )
    ).scalar_one()

    gallery_res = await db.execute(
        select(WorkUpdate, Road.nome_via)
        .join(Road, Road.id == WorkUpdate.road_id)
        .where(WorkUpdate.foto_prima_url.is_not(None), WorkUpdate.foto_dopo_url.is_not(None))
        .order_by(WorkUpdate.created_at.desc())
        .limit(20)
    )
    gallery = [
        BeforeAfterItem(
            id=wu.id,
            road_id=wu.road_id,
            nome_via=nome_via or "Strada senza nome",
            descrizione=wu.descrizione,
            foto_prima_url=wu.foto_prima_url,
            foto_dopo_url=wu.foto_dopo_url,
            created_at=wu.created_at,
        )
        for wu, nome_via in gallery_res.all()
    ]

    return StatsOut(
        strade_totali=road_stats[0],
        km_monitorati=round(road_stats[1] / 1000.0, 2),
        tratti_ripristinati=road_stats[2],
        tratti_in_lavorazione=road_stats[3],
        tratti_critici=road_stats[4],
        segnalazioni_attive=active_reports,
        before_after_gallery=gallery,
    )
