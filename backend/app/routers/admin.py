from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_admin, get_current_moderator
from app.database import get_db
from app.gamification import recalculate_user_points
from app.models import Report, ReportStatus, ReportUpvote, Road, RoadCompetence, RoadStatus, User, WorkUpdate
from app.privacy import process_and_save_photo
from app.schemas import AdminUserOut, AdminUserUpdateRequest, WorkUpdateOut
from app.services import recalculate_road_gravity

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
    moderator: User = Depends(get_current_moderator),
):
    """Aggiorna lo stato lavori (e opzionalmente la competenza) di una strada (Moderator/Admin)."""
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
        affected_users: set[int] = set()
        for r in reps:
            r.stato = ReportStatus.risolta
            if r.user_id:
                affected_users.add(r.user_id)
        await db.flush()
        for uid in affected_users:
            await recalculate_user_points(db, uid)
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
        admin_id=moderator.id,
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


@router.delete("/reports/{report_id}")
async def delete_spam_report(
    report_id: int,
    db: AsyncSession = Depends(get_db),
    moderator: User = Depends(get_current_moderator),
):
    """Elimina una segnalazione spam/offensiva e ricalcola la gravità della strada."""
    rep = (await db.execute(select(Report).where(Report.id == report_id))).scalar_one_or_none()
    if not rep:
        raise HTTPException(status_code=404, detail="Segnalazione non trovata.")

    road = (await db.execute(select(Road).where(Road.id == rep.road_id))).scalar_one_or_none()
    upvote_user_ids = (
        await db.execute(select(ReportUpvote.user_id).where(ReportUpvote.report_id == report_id))
    ).scalars().all()
    affected_users = {uid for uid in [rep.user_id, *upvote_user_ids] if uid is not None}

    await db.delete(rep)
    await db.flush()

    if road:
        await recalculate_road_gravity(db, road)
    for uid in affected_users:
        await recalculate_user_points(db, uid)

    await db.commit()
    return {"deleted": True, "report_id": report_id, "road_id": road.id if road else None}


@router.get("/users", response_model=list[AdminUserOut])
async def list_users(
    q: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(get_current_admin),
):
    """Lista utenti con conteggio segnalazioni (solo Admin)."""
    stmt = (
        select(User, func.count(Report.id).label("reports_count"))
        .outerjoin(Report, Report.user_id == User.id)
        .group_by(User.id)
        .order_by(User.created_at.desc())
    )
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(or_(User.email.ilike(pattern), User.display_name.ilike(pattern)))

    rows = (await db.execute(stmt)).all()
    return [
        AdminUserOut(
            id=u.id,
            email=u.email,
            display_name=u.display_name,
            role=u.role,
            is_verified=u.is_verified,
            is_active=u.is_active,
            created_at=u.created_at,
            reports_count=count,
        )
        for u, count in rows
    ]


@router.patch("/users/{user_id}", response_model=AdminUserOut)
async def update_user_access(
    user_id: int,
    payload: AdminUserUpdateRequest,
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(get_current_admin),
):
    """Aggiorna ruolo o stato attivo/sospeso di un utente (solo Admin)."""
    target = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not target:
        raise HTTPException(status_code=404, detail="Utente non trovato.")

    if target.id == admin_user.id:
        if payload.is_active is False:
            raise HTTPException(status_code=400, detail="Non puoi sospendere il tuo stesso account.")
        if payload.role is not None and payload.role != admin_user.role:
            raise HTTPException(status_code=400, detail="Non puoi modificare il tuo stesso ruolo.")

    if payload.role is not None:
        target.role = payload.role
    if payload.is_active is not None:
        target.is_active = payload.is_active

    await db.commit()
    await db.refresh(target)

    count = (
        await db.execute(select(func.count(Report.id)).where(Report.user_id == target.id))
    ).scalar_one()

    return AdminUserOut(
        id=target.id,
        email=target.email,
        display_name=target.display_name,
        role=target.role,
        is_verified=target.is_verified,
        is_active=target.is_active,
        created_at=target.created_at,
        reports_count=count,
    )
