import uuid
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.config import settings
from app.credits import DEFAULT_CREDIT_COSTS, get_setting_float, get_setting_int
from app.database import get_db
from app.integrations.email_provider import get_email_provider_status
from app.integrations.google_places import is_google_places_configured
from app.integrations.groq_ai import is_groq_configured
from app.integrations.payments import (
    create_razorpay_order,
    create_stripe_checkout_session,
    get_payment_providers_status,
)
from app.integrations.whatsapp_provider import is_whatsapp_configured
from app.models import CreditTransaction, PricingPlan, User, UserIntegration

router = APIRouter(tags=["Billing & Integrations"])


class CheckoutRequest(BaseModel):
    provider: str = "stripe"  # stripe | razorpay
    plan_slug: Optional[str] = None
    payg_credits: Optional[int] = None


class SaveIntegrationRequest(BaseModel):
    provider: str
    is_enabled: bool = True
    config_json: Dict[str, Any] = {}


@router.get("/api/billing/plans")
def get_plans(db: Session = Depends(get_db)):
    plans = (
        db.query(PricingPlan)
        .filter(PricingPlan.is_active.is_(True))
        .order_by(PricingPlan.sort_order.asc())
        .all()
    )
    payg_rate = get_setting_float(db, "payg_price_per_credit_usd", 0.20)
    return {
        "plans": [
            {
                "id": p.id,
                "slug": p.slug,
                "name": p.name,
                "monthly_price_usd": p.monthly_price_usd,
                "monthly_price_inr": p.monthly_price_inr,
                "credits_included": p.credits_included,
                "description": p.description,
                "features": p.features or [],
            }
            for p in plans
        ],
        "payg_price_per_credit_usd": payg_rate,
        "credit_costs": {
            k: get_setting_int(db, k, int(v))
            for k, v in DEFAULT_CREDIT_COSTS.items()
            if k.startswith("credit_cost_")
        },
    }


@router.get("/api/billing/summary")
def get_billing_summary(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    txs = (
        db.query(CreditTransaction)
        .filter(CreditTransaction.user_id == current_user.id)
        .order_by(CreditTransaction.created_at.desc())
        .limit(50)
        .all()
    )
    return {
        "plan_tier": current_user.plan_tier,
        "credits_balance": current_user.credits_balance,
        "payment_providers": get_payment_providers_status(),
        "transactions": [
            {
                "id": t.id,
                "amount": t.amount,
                "transaction_type": t.transaction_type,
                "description": t.description,
                "payment_provider": t.payment_provider,
                "payment_ref": t.payment_ref,
                "amount_usd": t.amount_usd,
                "status": t.status,
                "created_at": t.created_at.isoformat(),
            }
            for t in txs
        ],
    }


@router.post("/api/billing/checkout")
def start_checkout(
    payload: CheckoutRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item_name = ""
    amount_usd = 0.0
    amount_inr = 0.0
    credits = 0

    if payload.plan_slug:
        plan = db.query(PricingPlan).filter(PricingPlan.slug == payload.plan_slug).first()
        if not plan:
            raise HTTPException(status_code=404, detail="Pricing plan not found")
        item_name = f"Velora AI — {plan.name} Plan ({plan.credits_included} credits)"
        amount_usd = plan.monthly_price_usd
        amount_inr = plan.monthly_price_inr
        credits = plan.credits_included
    elif payload.payg_credits and payload.payg_credits >= 10:
        rate = get_setting_float(db, "payg_price_per_credit_usd", 0.20)
        credits = payload.payg_credits
        amount_usd = round(credits * rate, 2)
        amount_inr = round(amount_usd * 84.0, 2)
        item_name = f"Velora AI — {credits} Pay-As-You-Go Credits"
    else:
        raise HTTPException(status_code=400, detail="Select a plan or at least 10 PAYG credits.")

    meta = {"user_id": str(current_user.id), "credits": str(credits), "plan_slug": payload.plan_slug or "payg"}

    if payload.provider == "stripe":
        return create_stripe_checkout_session(
            user_email=current_user.email,
            item_name=item_name,
            amount_usd=amount_usd,
            metadata=meta,
        )
    elif payload.provider == "razorpay":
        return create_razorpay_order(
            amount_inr=amount_inr,
            receipt=f"velora_{current_user.id}_{uuid.uuid4().hex[:8]}",
            notes=meta,
        )
    else:
        raise HTTPException(status_code=400, detail="Unsupported payment provider. Use 'stripe' or 'razorpay'.")


@router.get("/api/integrations/status")
def integrations_status(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    saved = db.query(UserIntegration).filter(UserIntegration.user_id == current_user.id).all()
    saved_map = {s.provider: {"is_enabled": s.is_enabled, "config_json": s.config_json or {}} for s in saved}
    email_st = get_email_provider_status()
    pay_st = get_payment_providers_status()

    return {
        "providers": [
            {
                "id": "groq",
                "name": "Groq AI (Llama 3.3 70B)",
                "category": "AI Engine",
                "configured": is_groq_configured(),
                "env_vars": ["GROQ_API_KEY"],
                "description": "Powers website analysis, ICP research, lead scoring, personalized outreach, and AI assistant.",
                "user_config": saved_map.get("groq", {"is_enabled": is_groq_configured(), "config_json": {}}),
            },
            {
                "id": "google_places",
                "name": "Google Places API (New)",
                "category": "Lead Discovery",
                "configured": is_google_places_configured(),
                "env_vars": ["GOOGLE_PLACES_API_KEY"],
                "description": "Real-time global business discovery with verified addresses, websites, phones, and ratings.",
                "user_config": saved_map.get("google_places", {"is_enabled": is_google_places_configured(), "config_json": {}}),
            },
            {
                "id": "hunter",
                "name": "Hunter.io",
                "category": "Enrichment & Verification",
                "configured": bool(settings.HUNTER_API_KEY),
                "env_vars": ["HUNTER_API_KEY"],
                "description": "Domain contact discovery and SMTP email deliverability verification.",
                "user_config": saved_map.get("hunter", {"is_enabled": bool(settings.HUNTER_API_KEY), "config_json": {}}),
            },
            {
                "id": "apollo",
                "name": "Apollo.io",
                "category": "Enrichment",
                "configured": bool(settings.APOLLO_API_KEY),
                "env_vars": ["APOLLO_API_KEY"],
                "description": "B2B company firmographics, headcount, and decision-maker enrichment.",
                "user_config": saved_map.get("apollo", {"is_enabled": bool(settings.APOLLO_API_KEY), "config_json": {}}),
            },
            {
                "id": "resend",
                "name": "Resend Email API",
                "category": "Email Outreach",
                "configured": email_st["resend_configured"],
                "env_vars": ["RESEND_API_KEY", "EMAIL_FROM_ADDRESS"],
                "description": "High-deliverability transactional and outbound cold email sending.",
                "user_config": saved_map.get("resend", {"is_enabled": email_st["resend_configured"], "config_json": {}}),
            },
            {
                "id": "sendgrid",
                "name": "SendGrid Email API",
                "category": "Email Outreach",
                "configured": email_st["sendgrid_configured"],
                "env_vars": ["SENDGRID_API_KEY", "EMAIL_FROM_ADDRESS"],
                "description": "Enterprise outbound email delivery with open/click tracking.",
                "user_config": saved_map.get("sendgrid", {"is_enabled": email_st["sendgrid_configured"], "config_json": {}}),
            },
            {
                "id": "whatsapp",
                "name": "Meta WhatsApp Cloud API",
                "category": "WhatsApp Outreach",
                "configured": is_whatsapp_configured(),
                "env_vars": ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
                "description": "Official Meta WhatsApp Business Cloud API for compliant outbound messaging.",
                "user_config": saved_map.get("whatsapp", {"is_enabled": is_whatsapp_configured(), "config_json": {}}),
            },
            {
                "id": "stripe",
                "name": "Stripe Billing",
                "category": "Payments",
                "configured": pay_st["stripe_configured"],
                "env_vars": ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
                "description": "Global card subscriptions and pay-as-you-go credit checkout.",
                "user_config": saved_map.get("stripe", {"is_enabled": pay_st["stripe_configured"], "config_json": {}}),
            },
            {
                "id": "razorpay",
                "name": "Razorpay Billing",
                "category": "Payments",
                "configured": pay_st["razorpay_configured"],
                "env_vars": ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"],
                "description": "UPI, NetBanking, and Indian card payments in INR.",
                "user_config": saved_map.get("razorpay", {"is_enabled": pay_st["razorpay_configured"], "config_json": {}}),
            },
        ]
    }


@router.post("/api/integrations/save")
def save_integration(
    payload: SaveIntegrationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(UserIntegration)
        .filter(UserIntegration.user_id == current_user.id, UserIntegration.provider == payload.provider)
        .first()
    )
    if not row:
        row = UserIntegration(
            user_id=current_user.id,
            provider=payload.provider,
            is_enabled=payload.is_enabled,
            config_json=payload.config_json,
        )
        db.add(row)
    else:
        row.is_enabled = payload.is_enabled
        row.config_json = payload.config_json
    db.commit()
    return {"saved": True, "provider": payload.provider, "is_enabled": row.is_enabled}
