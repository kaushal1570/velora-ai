from sqlalchemy.orm import Session

from app.auth import hash_password
from app.config import settings
from app.credits import DEFAULT_CREDIT_COSTS
from app.models import PricingPlan, SystemSetting, User

DEFAULT_PLANS = [
    {
        "slug": "free_trial",
        "name": "Free Trial",
        "monthly_price_usd": 0.0,
        "monthly_price_inr": 0.0,
        "credits_included": 30,
        "description": "Test website analysis, ICP research, and real lead discovery free.",
        "features": [
            "30 free trial credits",
            "Live Website & ICP AI analysis",
            "CRM with CSV & Excel export",
            "AI Cold Email & WhatsApp drafts",
        ],
        "sort_order": 1,
    },
    {
        "slug": "starter",
        "name": "Starter",
        "monthly_price_usd": 49.0,
        "monthly_price_inr": 3999.0,
        "credits_included": 300,
        "description": "For solo founders and consultants building consistent B2B pipeline.",
        "features": [
            "300 monthly credits",
            "Google Places & enrichment integrations",
            "0-100 AI Lead Scoring with reasons",
            "Email & WhatsApp outreach campaigns",
            "Automated follow-up sequences",
        ],
        "sort_order": 2,
    },
    {
        "slug": "growth",
        "name": "Growth",
        "monthly_price_usd": 149.0,
        "monthly_price_inr": 11999.0,
        "credits_included": 1200,
        "description": "For B2B sales teams scaling outbound across email and WhatsApp.",
        "features": [
            "1,200 monthly credits",
            "Unlimited ICP profiles & campaigns",
            "AI reply detection & reply suggestions",
            "Meeting booking & CRM bulk actions",
            "Priority Groq AI & enrichment throughput",
        ],
        "sort_order": 3,
    },
    {
        "slug": "pro",
        "name": "Pro",
        "monthly_price_usd": 349.0,
        "monthly_price_inr": 28999.0,
        "credits_included": 3500,
        "description": "For agencies and high-velocity GTM teams running multi-channel outbound.",
        "features": [
            "3,500 monthly credits",
            "Dedicated Celery background queues",
            "Multi-channel Email + WhatsApp + Call scripts",
            "Custom credit allocation & API monitoring",
            "Dedicated onboarding & SLA support",
        ],
        "sort_order": 4,
    },
]

SETTING_DESCRIPTIONS = {
    "credit_cost_website_analysis": "Credits charged per AI Website Analysis",
    "credit_cost_icp_research": "Credits charged per AI ICP Research generation",
    "credit_cost_lead_discovery": "Credits charged per Lead Discovery search",
    "credit_cost_lead_scoring": "Credits charged per AI Lead Scoring call",
    "credit_cost_personalization": "Credits charged per AI Outreach Personalization",
    "credit_cost_email_send": "Credits charged per outbound email sent",
    "credit_cost_whatsapp_send": "Credits charged per WhatsApp Cloud API message sent",
    "credit_cost_ai_assistant": "Credits charged per AI Assistant message",
    "free_trial_credits": "Free trial credits awarded to new signups",
    "payg_price_per_credit_usd": "Pay-as-you-go price per credit in USD",
}


def seed_defaults(db: Session) -> None:
    # Seed Pricing Plans
    for p in DEFAULT_PLANS:
        existing = db.query(PricingPlan).filter(PricingPlan.slug == p["slug"]).first()
        if not existing:
            db.add(PricingPlan(**p))

    # Seed System Settings
    for key, val in DEFAULT_CREDIT_COSTS.items():
        existing = db.query(SystemSetting).filter(SystemSetting.key == key).first()
        if not existing:
            db.add(
                SystemSetting(
                    key=key,
                    value=str(val),
                    description=SETTING_DESCRIPTIONS.get(key, ""),
                )
            )

    # Seed Default Admin User
    admin_email = settings.ADMIN_EMAIL.lower().strip()
    admin = db.query(User).filter(User.email == admin_email).first()
    if not admin:
        db.add(
            User(
                email=admin_email,
                password_hash=hash_password(settings.ADMIN_PASSWORD),
                full_name="Velora Admin",
                company_name="Velora AI",
                website_url="https://velora.ai",
                role="admin",
                plan_tier="pro",
                credits_balance=10000,
                is_active=True,
            )
        )

    db.commit()
