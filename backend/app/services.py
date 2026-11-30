from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Report, ReportSeverity, ReportStatus, Road, RoadStatus

SEVERITY_WEIGHTS = {
    ReportSeverity.buca_singola: (2.0, 0.5),
    ReportSeverity.asfalto_dissestato: (5.0, 1.0),
    ReportSeverity.cedimento_grave: (10.0, 2.0),
}


async def recalculate_road_gravity(db: AsyncSession, road: Road, force_reopen: bool = False) -> None:
    """Recalculate road.indice_gravita and update road.stato_attuale from active reports."""
    res = await db.execute(
        select(Report).where(
            Report.road_id == road.id,
            Report.stato.in_([ReportStatus.aperta, ReportStatus.in_lavorazione]),
        )
    )
    active_reports = res.scalars().all()

    total_gravity = 0.0
    for rep in active_reports:
        base, per_upvote = SEVERITY_WEIGHTS[rep.gravita]
        total_gravity += base + per_upvote * max(0, rep.upvotes_count - 1)

    road.indice_gravita = round(total_gravity, 2)

    if road.stato_attuale == RoadStatus.in_lavorazione and not force_reopen:
        return

    if total_gravity == 0:
        if road.stato_attuale != RoadStatus.ripristinato:
            road.stato_attuale = RoadStatus.ottimo
    elif total_gravity < 5.0:
        road.stato_attuale = RoadStatus.discreto
    elif total_gravity < 12.0:
        road.stato_attuale = RoadStatus.usurato
    else:
        road.stato_attuale = RoadStatus.critico
