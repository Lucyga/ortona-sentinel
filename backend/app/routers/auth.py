from datetime import datetime, timedelta, timezone
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import create_access_token, get_current_user
from app.config import settings
from app.database import get_db
from app.gamification import get_user_gamification
from app.mailer import SmtpDeliveryError, send_magic_link_email
from app.models import MagicLinkToken, User, UserRole
from app.schemas import (
    AuthResponse,
    GamificationOut,
    MagicLinkRequest,
    MagicLinkVerifyRequest,
    PinVerifyRequest,
    ProfileUpdateRequest,
    UserOut,
)

router = APIRouter(prefix="/api/auth", tags=["Auth"])

MAGIC_LINK_COOLDOWN_SECONDS = 60


async def _get_or_create_user(db: AsyncSession, email: str, display_name: str | None = None) -> User:
    normalized = email.strip().lower()
    res = await db.execute(select(User).where(User.email == normalized))
    user = res.scalar_one_or_none()
    if user:
        if display_name and display_name.strip():
            user.display_name = display_name.strip()
            await db.commit()
            await db.refresh(user)
        return user

    role = UserRole.admin if normalized == settings.ADMIN_EMAIL.strip().lower() else UserRole.citizen
    user = User(
        email=normalized,
        display_name=(display_name.strip() if display_name and display_name.strip() else normalized.split("@")[0]),
        role=role,
        is_verified=False,
        is_active=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


@router.post("/magic-link")
async def request_magic_link(
    payload: MagicLinkRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """Genera un Magic Link monouso valido 15 minuti e lo invia via SMTP (o log locale se SMTP_HOST è vuoto)."""
    normalized = payload.email.strip().lower()

    existing_user = (
        await db.execute(select(User).where(User.email == normalized))
    ).scalar_one_or_none()
    if existing_user and not existing_user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account sospeso. Contatta l'amministratore.",
        )

    cooldown_since = datetime.now(timezone.utc) - timedelta(seconds=MAGIC_LINK_COOLDOWN_SECONDS)
    recent = (
        await db.execute(
            select(MagicLinkToken)
            .where(
                MagicLinkToken.email == normalized,
                MagicLinkToken.created_at >= cooldown_since,
            )
            .order_by(MagicLinkToken.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    if recent:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Attendi almeno 60 secondi prima di richiedere un nuovo Magic Link.",
        )

    raw_token = secrets.token_urlsafe(32)
    pin_code = f"{secrets.randbelow(1_000_000):06d}"
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)
    ml = MagicLinkToken(
        email=normalized,
        display_name=payload.display_name.strip() if payload.display_name else None,
        token=raw_token,
        pin_code=pin_code,
        failed_attempts=0,
        expires_at=expires_at,
    )
    db.add(ml)
    await db.commit()

    base_url = settings.APP_BASE_URL.rstrip("/")
    if base_url == "http://localhost:8080":
        req_origin = request.headers.get("origin")
        if req_origin:
            base_url = req_origin.rstrip("/")

    link = f"{base_url}/?magic_token={raw_token}"
    try:
        sent_via_smtp = send_magic_link_email(normalized, link, pin_code)
    except SmtpDeliveryError as exc:
        print(f"[SMTP ERROR] [{exc.code}] {exc.raw}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Errore invio email [{exc.code}]: {exc.hint}",
        )

    if sent_via_smtp:
        return {
            "message": "Email inviata! Inserisci il codice a 6 cifre qui sotto oppure clicca il Magic Link.",
            "smtp_sent": True,
        }

    print(f"[MAGIC LINK - DEV FALLBACK] {normalized} -> PIN: {pin_code} | {link}")
    return {
        "message": "SMTP non configurato: inserisci il codice locale a 6 cifre o apri il link.",
        "smtp_sent": False,
        "dev_magic_link": link,
        "dev_pin": pin_code,
    }


@router.post("/verify-magic-link", response_model=AuthResponse)
async def verify_magic_link(payload: MagicLinkVerifyRequest, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(MagicLinkToken).where(MagicLinkToken.token == payload.token))
    ml = res.scalar_one_or_none()

    if not ml or ml.used or ml.expires_at < datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Magic link non valido o scaduto.",
        )

    user = await _get_or_create_user(db, ml.email, ml.display_name)
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account sospeso. Contatta l'amministratore.",
        )

    ml.used = True
    user.is_verified = True
    await db.commit()
    await db.refresh(user)

    token = create_access_token(user)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/verify-pin", response_model=AuthResponse)
async def verify_pin(payload: PinVerifyRequest, db: AsyncSession = Depends(get_db)):
    normalized = payload.email.strip().lower()
    now = datetime.now(timezone.utc)

    res = await db.execute(
        select(MagicLinkToken)
        .where(
            MagicLinkToken.email == normalized,
            MagicLinkToken.used.is_(False),
            MagicLinkToken.expires_at >= now,
        )
        .order_by(MagicLinkToken.created_at.desc())
        .limit(1)
    )
    ml = res.scalar_one_or_none()
    if not ml or not ml.pin_code:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nessun codice attivo trovato o codice scaduto. Richiedine uno nuovo.",
        )

    if ml.failed_attempts >= 5:
        ml.used = True
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Troppi tentativi errati. Richiedi un nuovo codice.",
        )

    if not secrets.compare_digest(ml.pin_code, payload.pin.strip()):
        ml.failed_attempts += 1
        if ml.failed_attempts >= 5:
            ml.used = True
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Codice PIN errato.",
        )

    user = await _get_or_create_user(db, ml.email, ml.display_name)
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account sospeso. Contatta l'amministratore.",
        )

    ml.used = True
    user.is_verified = True
    await db.commit()
    await db.refresh(user)

    token = create_access_token(user)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
async def get_me(user: User = Depends(get_current_user)):
    return UserOut.model_validate(user)


@router.patch("/me", response_model=UserOut)
async def update_me(
    payload: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if payload.display_name is not None:
        user.display_name = payload.display_name.strip()
    if payload.leaderboard_opt_out is not None:
        user.leaderboard_opt_out = payload.leaderboard_opt_out
    await db.commit()
    await db.refresh(user)
    return UserOut.model_validate(user)


@router.get("/me/gamification", response_model=GamificationOut)
async def get_my_gamification(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await get_user_gamification(db, user)


@router.get("/me/reports")
async def get_my_reports(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Elenco delle segnalazioni inviate dall'utente corrente."""
    sql = text(
        """
        SELECT
            rep.id,
            rep.road_id,
            COALESCE(r.nome_via, 'Strada senza nome') AS nome_via,
            rep.gravita,
            rep.stato,
            rep.nota,
            rep.foto_url,
            rep.upvotes_count,
            rep.created_at
        FROM reports rep
        JOIN roads r ON r.id = rep.road_id
        WHERE rep.user_id = :user_id
        ORDER BY rep.created_at DESC
        LIMIT 50
        """
    )
    rows = (await db.execute(sql, {"user_id": user.id})).mappings().all()
    return [dict(row) for row in rows]
