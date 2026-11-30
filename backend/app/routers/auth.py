from datetime import datetime, timedelta, timezone
import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import create_access_token, get_current_user
from app.config import settings
from app.database import get_db
from app.models import MagicLinkToken, User, UserRole
from app.schemas import (
    AuthResponse,
    MagicLinkRequest,
    MagicLinkVerifyRequest,
    QuickRegisterRequest,
    UserOut,
)

router = APIRouter(prefix="/api/auth", tags=["Auth"])


async def _get_or_create_user(db: AsyncSession, email: str, display_name: str | None = None) -> User:
    normalized = email.strip().lower()
    res = await db.execute(select(User).where(User.email == normalized))
    user = res.scalar_one_or_none()
    if user:
        if display_name and not user.display_name:
            user.display_name = display_name
            await db.commit()
            await db.refresh(user)
        return user

    role = UserRole.admin if normalized == settings.ADMIN_EMAIL.strip().lower() else UserRole.citizen
    user = User(
        email=normalized,
        display_name=display_name or normalized.split("@")[0],
        role=role,
        is_verified=False,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


@router.post("/register", response_model=AuthResponse)
async def quick_register(payload: QuickRegisterRequest, db: AsyncSession = Depends(get_db)):
    """Registrazione/accesso rapido con email e rilascio immediato di JWT."""
    user = await _get_or_create_user(db, payload.email, payload.display_name)
    token = create_access_token(user)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/magic-link")
async def request_magic_link(payload: MagicLinkRequest, db: AsyncSession = Depends(get_db)):
    """Genera un Magic Link monouso valido 15 minuti."""
    normalized = payload.email.strip().lower()
    await _get_or_create_user(db, normalized)

    raw_token = secrets.token_urlsafe(32)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)
    ml = MagicLinkToken(email=normalized, token=raw_token, expires_at=expires_at)
    db.add(ml)
    await db.commit()

    link = f"{settings.APP_BASE_URL}/?magic_token={raw_token}"
    print(f"[MAGIC LINK] {normalized} -> {link}")
    return {
        "message": "Magic link generato. Controlla la tua email (o i log del server in locale).",
        "dev_token": raw_token,
        "dev_magic_link": link,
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

    ml.used = True
    user = await _get_or_create_user(db, ml.email)
    user.is_verified = True
    await db.commit()
    await db.refresh(user)

    token = create_access_token(user)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
async def get_me(user: User = Depends(get_current_user)):
    return UserOut.model_validate(user)
