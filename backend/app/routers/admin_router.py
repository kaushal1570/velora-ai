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
