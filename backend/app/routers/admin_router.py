from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.credits import add_credits
from app.database import get_db
from app.models import (
    APIUsageLog,
    Campaign,
    CreditTransaction,
    Lead,
    PricingPlan,
    SystemSetting,
    User,
)

router = APIRouter(prefix="/api/admin", tags=["Admin Panel"])


class AdminUserUpdateRequest(BaseModel):
    role: Optional[str] = None
    is_active: Optional[bool] = None
    plan_tier: Optional[str] = None
    credit_adjustment: Optional[int] = None
    adjustment_reason: str = "Admin credit adjustment"


class AdminPlanUpdateRequest(BaseModel):
    name: Optional[str] = None
    monthly_price_usd: Optional[float] = None
    monthly_price_inr: Optional[float] = None
    credits_included: Optional[int] = None
    description: Optional[str] = None
    features: Optional[List[str]] = None
    is_active: Optional[bool] = None


class AdminSettingsUpdateRequest(BaseModel):
    settings: Dict[str, str]


@router.get("/overview")
def admin_overview(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    total_users = db.query(func.count(User.id)).scalar() or 0
    active_users = db.query(func.count(User.id)).filter(User.is_active.is_(True)).scalar() or 0
    total_leads = db.query(func.count(Lead.id)).scalar() or 0
    total_campaigns = db.query(func.count(Campaign.id)).scalar() or 0
    active_campaigns = db.query(func.count(Campaign.id)).filter(Campaign.status == "active").scalar() or 0
    total_revenue_usd = (
        db.query(func.coalesce(func.sum(CreditTransaction.amount_usd), 0.0))
        .filter(CreditTransaction.amount_usd > 0)
        .scalar()
        or 0.0
    )
    total_api_calls = db.query(func.count(APIUsageLog.id)).scalar() or 0
    credits_consumed = (
        db.query(func.coalesce(func.sum(CreditTransaction.amount), 0))
        .filter(CreditTransaction.amount < 0)
        .scalar()
        or 0
    )

    provider_counts = (
        db.query(APIUsageLog.provider, func.count(APIUsageLog.id))
        .group_by(APIUsageLog.provider)
        .all()
    )

    return {
        "total_users": total_users,
        "active_users": active_users,
        "total_leads": total_leads,
        "total_campaigns": total_campaigns,
        "active_campaigns": active_campaigns,
        "total_revenue_usd": round(float(total_revenue_usd), 2),
        "total_api_calls": total_api_calls,
        "total_credits_consumed": abs(int(credits_consumed)),
        "api_by_provider": [{"provider": p, "calls": c} for p, c in provider_counts],
    }


@router.get("/users")
def admin_list_users(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "full_name": u.full_name,
            "company_name": u.company_name,
            "role": u.role,
            "is_active": u.is_active,
            "plan_tier": u.plan_tier,
            "credits_balance": u.credits_balance,
            "created_at": u.created_at.isoformat(),
        }
        for u in users
    ]


@router.patch("/users/{user_id}")
def admin_update_user(
    user_id: int,
    payload: AdminUserUpdateRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")

    if payload.role in ("user", "admin"):
        u.role = payload.role
    if payload.is_active is not None:
        u.is_active = payload.is_active
    if payload.plan_tier is not None:
        u.plan_tier = payload.plan_tier
    if payload.credit_adjustment and payload.credit_adjustment != 0:
        add_credits(
            db,
            user=u,
            amount=payload.credit_adjustment,
            transaction_type="admin_adjustment",
            description=payload.adjustment_reason,
            payment_provider="admin",
        )

    db.commit()
    db.refresh(u)
    return {
        "id": u.id,
        "email": u.email,
        "role": u.role,
        "is_active": u.is_active,
        "plan_tier": u.plan_tier,
        "credits_balance": u.credits_balance,
    }


@router.get("/plans")
def admin_list_plans(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    plans = db.query(PricingPlan).order_by(PricingPlan.sort_order.asc()).all()
    return [
        {
            "id": p.id,
            "slug": p.slug,
            "name": p.name,
            "monthly_price_usd": p.monthly_price_usd,
            "monthly_price_inr": p.monthly_price_inr,
            "credits_included": p.credits_included,
            "description": p.description,
            "features": p.features or [],
            "is_active": p.is_active,
        }
        for p in plans
    ]


@router.put("/plans/{plan_id}")
def admin_update_plan(
    plan_id: int,
    payload: AdminPlanUpdateRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    plan = db.query(PricingPlan).filter(PricingPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(plan, field, val)
    db.commit()
    db.refresh(plan)
    return {"updated": True, "id": plan.id, "name": plan.name, "monthly_price_usd": plan.monthly_price_usd}


@router.get("/api-usage")
def admin_api_usage(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    logs = db.query(APIUsageLog).order_by(APIUsageLog.created_at.desc()).limit(150).all()
    return [
        {
            "id": l.id,
            "user_id": l.user_id,
            "provider": l.provider,
            "endpoint": l.endpoint,
            "credits_used": l.credits_used,
            "status_code": l.status_code,
            "latency_ms": l.latency_ms,
            "error_message": l.error_message,
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ]


@router.get("/campaigns")
def admin_all_campaigns(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(Campaign).order_by(Campaign.created_at.desc()).limit(100).all()
    user_map = {u.id: u.email for u in db.query(User).all()}
    return [
        {
            "id": c.id,
            "user_email": user_map.get(c.user_id, ""),
            "name": c.name,
            "channel": c.channel,
            "status": c.status,
            "total_leads": c.total_leads,
            "sent_count": c.sent_count,
            "replied_count": c.replied_count,
            "meetings_booked": c.meetings_booked,
            "created_at": c.created_at.isoformat(),
        }
        for c in rows
    ]


@router.get("/revenue")
def admin_revenue(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    txs = db.query(CreditTransaction).order_by(CreditTransaction.created_at.desc()).limit(150).all()
    user_map = {u.id: u.email for u in db.query(User).all()}
    total_usd = sum(float(t.amount_usd or 0.0) for t in txs if (t.amount_usd or 0.0) > 0)
    return {
        "total_revenue_usd": round(total_usd, 2),
        "transactions": [
            {
                "id": t.id,
                "user_email": user_map.get(t.user_id, ""),
                "amount": t.amount,
                "transaction_type": t.transaction_type,
                "description": t.description,
                "payment_provider": t.payment_provider,
                "amount_usd": t.amount_usd,
                "status": t.status,
                "created_at": t.created_at.isoformat(),
            }
            for t in txs
        ],
    }


@router.get("/settings")
def admin_get_settings(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(SystemSetting).order_by(SystemSetting.key.asc()).all()
    return [{"key": r.key, "value": r.value, "description": r.description} for r in rows]


@router.put("/settings")
def admin_update_settings(
    payload: AdminSettingsUpdateRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    for key, value in payload.settings.items():
        row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
        if row:
            row.value = str(value)
        else:
            db.add(SystemSetting(key=key, value=str(value), description="Custom system setting"))
    db.commit()
    return {"updated": len(payload.settings)}


MANAGED_API_KEYS = [
    {"key": "GROQ_API_KEY", "label": "Groq AI API Key", "category": "AI Engine", "placeholder": "gsk_...", "docs_url": "https://console.groq.com/keys", "secret": True},
    {"key": "GROQ_MODEL", "label": "Groq Model Name", "category": "AI Engine", "placeholder": "llama-3.3-70b-versatile", "docs_url": "https://console.groq.com/docs/models", "secret": False},
    {"key": "GOOGLE_PLACES_API_KEY", "label": "Google Places API Key", "category": "Lead Discovery", "placeholder": "AIza...", "docs_url": "https://console.cloud.google.com/apis/library/places-backend.googleapis.com", "secret": True},
    {"key": "HUNTER_API_KEY", "label": "Hunter.io API Key", "category": "Enrichment & Email Verification", "placeholder": "hunter_...", "docs_url": "https://hunter.io/api", "secret": True},
    {"key": "APOLLO_API_KEY", "label": "Apollo.io API Key", "category": "Enrichment", "placeholder": "apollo_...", "docs_url": "https://app.apollo.io/#/settings/integrations/api", "secret": True},
    {"key": "ABSTRACT_EMAIL_API_KEY", "label": "Abstract Email Verification Key", "category": "Enrichment & Email Verification", "placeholder": "abstract_...", "docs_url": "https://www.abstractapi.com/api/email-verification-validation-api", "secret": True},
    {"key": "RESEND_API_KEY", "label": "Resend Email API Key", "category": "Email Outreach", "placeholder": "re_...", "docs_url": "https://resend.com/api-keys", "secret": True},
    {"key": "SENDGRID_API_KEY", "label": "SendGrid API Key", "category": "Email Outreach", "placeholder": "SG....", "docs_url": "https://app.sendgrid.com/settings/api_keys", "secret": True},
    {"key": "EMAIL_FROM_ADDRESS", "label": "Sender From Email", "category": "Email Outreach", "placeholder": "outreach@yourdomain.com", "docs_url": "", "secret": False},
    {"key": "EMAIL_FROM_NAME", "label": "Sender From Name", "category": "Email Outreach", "placeholder": "Velora AI Outreach", "docs_url": "", "secret": False},
    {"key": "WHATSAPP_ACCESS_TOKEN", "label": "Meta WhatsApp Access Token", "category": "WhatsApp Cloud API", "placeholder": "EAAG...", "docs_url": "https://developers.facebook.com/apps", "secret": True},
    {"key": "WHATSAPP_PHONE_NUMBER_ID", "label": "WhatsApp Phone Number ID", "category": "WhatsApp Cloud API", "placeholder": "123456789012345", "docs_url": "https://developers.facebook.com/apps", "secret": False},
    {"key": "STRIPE_SECRET_KEY", "label": "Stripe Secret Key", "category": "Payments", "placeholder": "sk_live_... or sk_test_...", "docs_url": "https://dashboard.stripe.com/apikeys", "secret": True},
    {"key": "RAZORPAY_KEY_ID", "label": "Razorpay Key ID", "category": "Payments", "placeholder": "rzp_live_... or rzp_test_...", "docs_url": "https://dashboard.razorpay.com/app/keys", "secret": False},
    {"key": "RAZORPAY_KEY_SECRET", "label": "Razorpay Key Secret", "category": "Payments", "placeholder": "Razorpay secret", "docs_url": "https://dashboard.razorpay.com/app/keys", "secret": True},
]

MANAGED_KEY_SET = {item["key"] for item in MANAGED_API_KEYS}


def _mask_secret(val: str, is_secret: bool) -> str:
    if not val:
        return ""
    if not is_secret:
        return val
    if len(val) <= 8:
        return "••••••••"
    return f"{val[:4]}••••••••{val[-4:]}"


def load_api_keys_from_db(db: Session) -> None:
    """Apply saved Admin API keys from PostgreSQL/SQLite into live runtime settings."""
    from app.config import settings as runtime_settings

    rows = db.query(SystemSetting).filter(SystemSetting.key.like("api_key:%")).all()
    for r in rows:
        name = r.key.removeprefix("api_key:")
        if name in MANAGED_KEY_SET and hasattr(runtime_settings, name):
            setattr(runtime_settings, name, r.value)


class AdminAPIKeysUpdateRequest(BaseModel):
    keys: Dict[str, str]


@router.get("/api-keys")
def admin_get_api_keys(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    from app.config import settings as runtime_settings

    load_api_keys_from_db(db)
    result = []
    for item in MANAGED_API_KEYS:
        val = str(getattr(runtime_settings, item["key"], "") or "").strip()
        result.append(
            {
                **item,
                "configured": bool(val),
                "masked_value": _mask_secret(val, item["secret"]),
            }
        )
    return {"keys": result}


@router.put("/api-keys")
def admin_update_api_keys(
    payload: AdminAPIKeysUpdateRequest,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    from app.config import settings as runtime_settings

    updated = 0
    for key_name, raw_val in payload.keys.items():
        if key_name not in MANAGED_KEY_SET:
            continue
        val = (raw_val or "").strip()
        db_key = f"api_key:{key_name}"
        row = db.query(SystemSetting).filter(SystemSetting.key == db_key).first()

        if val == "__CLEAR__":
            if row:
                db.delete(row)
            if hasattr(runtime_settings, key_name):
                setattr(runtime_settings, key_name, "")
            updated += 1
        elif val:
            if row:
                row.value = val
            else:
                db.add(SystemSetting(key=db_key, value=val, description=f"Admin-managed API key: {key_name}"))
            if hasattr(runtime_settings, key_name):
                setattr(runtime_settings, key_name, val)
            updated += 1

    db.commit()
    return {"updated": updated, "message": "API keys saved and activated live immediately!"}
