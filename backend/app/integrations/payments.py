from typing import Any, Dict
import httpx
import stripe

from app.config import settings


def get_payment_providers_status() -> Dict[str, bool]:
    return {
        "stripe_configured": bool(settings.STRIPE_SECRET_KEY and settings.STRIPE_SECRET_KEY.strip()),
        "razorpay_configured": bool(
            settings.RAZORPAY_KEY_ID
            and settings.RAZORPAY_KEY_ID.strip()
            and settings.RAZORPAY_KEY_SECRET
            and settings.RAZORPAY_KEY_SECRET.strip()
        ),
    }


def create_stripe_checkout_session(
    user_email: str,
    item_name: str,
    amount_usd: float,
    metadata: Dict[str, str],
) -> Dict[str, Any]:
    if not settings.STRIPE_SECRET_KEY:
        return {
            "configured": False,
            "provider": "stripe",
            "checkout_url": "",
            "error": "STRIPE_SECRET_KEY is not configured in .env.",
        }

    stripe.api_key = settings.STRIPE_SECRET_KEY.strip()
    try:
        session = stripe.checkout.Session.create(
            payment_method_types=["card"],
            customer_email=user_email,
            line_items=[
                {
                    "price_data": {
                        "currency": "usd",
                        "product_data": {"name": item_name},
                        "unit_amount": int(round(amount_usd * 100)),
                    },
                    "quantity": 1,
                }
            ],
            mode="payment",
            success_url=f"{settings.APP_URL}/dashboard/billing?status=success",
            cancel_url=f"{settings.APP_URL}/dashboard/billing?status=cancelled",
            metadata=metadata,
        )
        return {
            "configured": True,
            "provider": "stripe",
            "session_id": session.id,
            "checkout_url": session.url,
            "error": "",
        }
    except Exception as exc:
        return {
            "configured": True,
            "provider": "stripe",
            "checkout_url": "",
            "error": str(exc)[:250],
        }


def create_razorpay_order(
    amount_inr: float,
    receipt: str,
    notes: Dict[str, str],
) -> Dict[str, Any]:
    if not (settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET):
        return {
            "configured": False,
            "provider": "razorpay",
            "order_id": "",
            "error": "RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not configured in .env.",
        }

    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.post(
                "https://api.razorpay.com/v1/orders",
                auth=(settings.RAZORPAY_KEY_ID.strip(), settings.RAZORPAY_KEY_SECRET.strip()),
                json={
                    "amount": int(round(amount_inr * 100)),  # paise
                    "currency": "INR",
                    "receipt": receipt[:40],
                    "notes": notes,
                },
            )
            if resp.status_code in (200, 201):
                data = resp.json()
                return {
                    "configured": True,
                    "provider": "razorpay",
                    "order_id": data.get("id", ""),
                    "key_id": settings.RAZORPAY_KEY_ID.strip(),
                    "amount": data.get("amount"),
                    "currency": "INR",
                    "error": "",
                }
            return {
                "configured": True,
                "provider": "razorpay",
                "order_id": "",
                "error": f"Razorpay HTTP {resp.status_code}: {resp.text[:250]}",
            }
    except Exception as exc:
        return {"configured": True, "provider": "razorpay", "order_id": "", "error": str(exc)[:250]}
