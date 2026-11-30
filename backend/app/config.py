from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql+asyncpg://ortona:ortona_secret@db:5432/ortona_strade"
    SYNC_DATABASE_URL: str = "postgresql://ortona:ortona_secret@db:5432/ortona_strade"
    JWT_SECRET: str = "change-this-super-secret-jwt-key-ortona-2026"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_HOURS: int = 168
    UPLOAD_DIR: str = "/data/uploads"
    ADMIN_EMAIL: str = "admin@comune.ortona.ch.it"
    APP_BASE_URL: str = "http://localhost:8080"

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
