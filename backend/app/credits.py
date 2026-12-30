import time
from typing import Optional
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models import APIUsageLog, CreditTransaction, SystemSetting, User

DEFAULT_CREDIT_COSTS = {
    "credit_cost_website_analysis": 2,
    "credit_cost_icp_research": 2,
    "credit_cost_lead_discovery": 5,
    "credit_cost_lead_scoring": 1,
    "credit_cost_personalization": 1,
    "credit_cost_email_send": 1,
    "credit_cost_whatsapp_send": 2,
    "credit_cost_ai_assistant": 1,
    "free_trial_credits": 30,
    "payg_price_per_credit_usd": 0.20,
}


def get_setting_int(db: Session, key: str, default: int) -> int:
    row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    if not row:
        return default
    try:
        return int(float(row.value))
    except ValueError:
        return default


def get_setting_float(db: Session, key: str, default: float) -> float:
    row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    if not row:
        return default
    try:
        return float(row.value)
    except ValueError:
        return default


def get_credit_cost(db: Session, action_key: str) -> int:
    default = int(DEFAULT_CREDIT_COSTS.get(action_key, 1))
    return get_setting_int(db, action_key, default)


def deduct_credits(db: Session, user: User, cost: int, description: str) -> None:
    if cost <= 0:
        return
    if user.role == "admin":
        return
    if user.credits_balance < cost:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=f"Insufficient credits. Required: {cost}, Available: {user.credits_balance}. Please top up credits in Billing.",
        )
    user.credits_balance -= cost
    tx = CreditTransaction(
        user_id=user.id,
        amount=-cost,
        transaction_type="usage",
        description=description,
        payment_provider="system",
        status="completed",
    )
    db.add(tx)
    db.flush()


def add_credits(
    db: Session,
    user: User,
    amount: int,
    transaction_type: str,
    description: str,
    payment_provider: str = "system",
    payment_ref: str = "",
    amount_usd: float = 0.0,
) -> CreditTransaction:
    user.credits_balance += amount
    tx = CreditTransaction(
        user_id=user.id,
        amount=amount,
        transaction_type=transaction_type,
        description=description,
        payment_provider=payment_provider,
        payment_ref=payment_ref,
        amount_usd=amount_usd,
        status="completed",
    )
    db.add(tx)
    db.flush()
    return tx


def log_api_usage(
    db: Session,
    user_id: Optional[int],
    provider: str,
    endpoint: str,
    credits_used: int = 0,
    status_code: int = 200,
    start_time: Optional[float] = None,
    error_message: str = "",
) -> None:
    latency_ms = int((time.time() - start_time) * 1000) if start_time else 0
    log = APIUsageLog(
        user_id=user_id,
        provider=provider,
        endpoint=endpoint,
        credits_used=credits_used,
        status_code=status_code,
        latency_ms=latency_ms,
        error_message=error_message[:1000] if error_message else "",
    )
    db.add(log)
    db.flush()
