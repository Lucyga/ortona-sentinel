"""Civic gamification engine: points recalculation, levels, and thematic badges."""

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Report, ReportStatus, ReportUpvote, User

LEVELS = [
    {"level": 1, "name": "Osservatore", "min_points": 0},
    {"level": 2, "name": "Sentinella", "min_points": 30},
    {"level": 3, "name": "Esploratore di Ortona", "min_points": 100},
    {"level": 4, "name": "Custode delle Strade", "min_points": 250},
    {"level": 5, "name": "Ambasciatore Civico", "min_points": 500},
]


def compute_level_info(points: int) -> dict:
    current = LEVELS[0]
    next_level = None
    for idx, lvl in enumerate(LEVELS):
        if points >= lvl["min_points"]:
            current = lvl
            next_level = LEVELS[idx + 1] if idx + 1 < len(LEVELS) else None

    if next_level is None:
        progress_pct = 100
    else:
        span = next_level["min_points"] - current["min_points"]
        progress_pct = min(100, max(0, int(((points - current["min_points"]) / span) * 100)))

    return {
        "level": current["level"],
        "level_name": current["name"],
        "next_level_name": next_level["name"] if next_level else None,
        "next_level_points": next_level["min_points"] if next_level else None,
        "progress_pct": progress_pct,
    }


async def recalculate_user_points(db: AsyncSession, user_id: int | None) -> int:
    """
    Idempotently recalculate civic_points for a user from their active/resolved reports and upvotes:
    - +10 pt per segnalazione inviata
    - +5 pt per ogni conferma ricevuta da altri utenti
    - +20 pt per ogni segnalazione ripristinata/risolta
    - +2 pt per ogni conferma data a segnalazioni altrui
    """
    if not user_id:
        return 0

    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not user:
        return 0

    reports_count, resolved_count = (
        await db.execute(
            select(
                func.count(Report.id),
                func.count(Report.id).filter(Report.stato == ReportStatus.risolta),
            ).where(Report.user_id == user_id)
        )
    ).one()

    received_upvotes = (
        await db.execute(
            select(func.count(ReportUpvote.id))
            .join(Report, Report.id == ReportUpvote.report_id)
            .where(Report.user_id == user_id, ReportUpvote.user_id != user_id)
        )
    ).scalar_one()

    given_upvotes = (
        await db.execute(
            select(func.count(ReportUpvote.id))
            .join(Report, Report.id == ReportUpvote.report_id)
            .where(ReportUpvote.user_id == user_id, Report.user_id != user_id)
        )
    ).scalar_one()

    total_points = (
        int(reports_count) * 10
        + int(received_upvotes) * 5
        + int(resolved_count) * 20
        + int(given_upvotes) * 2
    )
    user.civic_points = total_points
    return total_points


async def get_user_gamification(db: AsyncSession, user: User) -> dict:
    reports_count, resolved_count, max_upvotes = (
        await db.execute(
            select(
                func.count(Report.id),
                func.count(Report.id).filter(Report.stato == ReportStatus.risolta),
                func.coalesce(func.max(Report.upvotes_count), 0),
            ).where(Report.user_id == user.id)
        )
    ).one()

    given_upvotes = (
        await db.execute(
            select(func.count(ReportUpvote.id))
            .join(Report, Report.id == ReportUpvote.report_id)
            .where(ReportUpvote.user_id == user.id, Report.user_id != user.id)
        )
    ).scalar_one()

    badges = [
        {
            "id": "prima_segnalazione",
            "title": "Prima Segnalazione",
            "description": "Hai inviato la tua prima segnalazione geolocalizzata.",
            "unlocked": reports_count >= 1,
        },
        {
            "id": "sentinella_attiva",
            "title": "Sentinella Attiva",
            "description": "Hai confermato almeno 5 segnalazioni di altri cittadini.",
            "unlocked": given_upvotes >= 5,
        },
        {
            "id": "occhio_di_falco",
            "title": "Occhio di Falco",
            "description": "Una tua segnalazione ha raggiunto almeno 5 conferme.",
            "unlocked": max_upvotes >= 5,
        },
        {
            "id": "strada_ripristinata",
            "title": "Strada Ripristinata",
            "description": "Almeno una tua segnalazione è stata risolta dal Comune.",
            "unlocked": resolved_count >= 1,
        },
        {
            "id": "veterano_ortona",
            "title": "Veterano di Ortona",
            "description": "Hai inviato almeno 10 segnalazioni sul territorio.",
            "unlocked": reports_count >= 10,
        },
    ]

    level_info = compute_level_info(user.civic_points)
    return {
        "civic_points": user.civic_points,
        **level_info,
        "badges": badges,
    }
