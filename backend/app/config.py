from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Velora AI"
    APP_ENV: str = "development"
    APP_URL: str = "http://localhost:5173"
    API_URL: str = "http://localhost:8000"
    SECRET_KEY: str = "velora-dev-secret-key-change-in-production-9f8e7d6c5b4a"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    DATABASE_URL: str = "postgresql+psycopg2://velora:velora_dev_pass@localhost:5432/velora_db"
    REDIS_URL: str = "redis://localhost:6379/0"
    CELERY_BROKER_URL: str = "redis://localhost:6379/0"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/1"

    # AI (Groq)
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "llama-3.3-70b-versatile"

    # Lead Discovery & Enrichment
    GOOGLE_PLACES_API_KEY: str = ""
    HUNTER_API_KEY: str = ""
    APOLLO_API_KEY: str = ""
    ABSTRACT_EMAIL_API_KEY: str = ""

    # Email Outreach
    EMAIL_PROVIDER: str = "resend"
    RESEND_API_KEY: str = ""
    SENDGRID_API_KEY: str = ""
    EMAIL_FROM_ADDRESS: str = "outreach@velora.ai"
    EMAIL_FROM_NAME: str = "Velora AI"

    # WhatsApp Cloud API
    WHATSAPP_ACCESS_TOKEN: str = ""
    WHATSAPP_PHONE_NUMBER_ID: str = ""
    WHATSAPP_VERIFY_TOKEN: str = "velora_whatsapp_webhook_verify"
    WHATSAPP_API_VERSION: str = "v21.0"

    # Payments
    STRIPE_SECRET_KEY: str = ""
    STRIPE_WEBHOOK_SECRET: str = ""
    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""

    # Default Admin
    ADMIN_EMAIL: str = "admin@velora.ai"
    ADMIN_PASSWORD: str = "Admin@Velora2026!"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
