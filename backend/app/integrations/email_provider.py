from typing import Any, Dict, Optional
import httpx

from app.config import settings


def get_email_provider_status() -> Dict[str, Any]:
    resend_ok = bool(settings.RESEND_API_KEY and settings.RESEND_API_KEY.strip())
    sendgrid_ok = bool(settings.SENDGRID_API_KEY and settings.SENDGRID_API_KEY.strip())
    active = "resend" if resend_ok else ("sendgrid" if sendgrid_ok else "none")
    return {
        "configured": resend_ok or sendgrid_ok,
        "active_provider": active,
        "resend_configured": resend_ok,
        "sendgrid_configured": sendgrid_ok,
        "from_address": settings.EMAIL_FROM_ADDRESS,
    }


def send_outbound_email(
    to_email: str,
    subject: str,
    body: str,
    from_email: Optional[str] = None,
    from_name: Optional[str] = None,
) -> Dict[str, Any]:
    """Send an outbound email via Resend or SendGrid. Never fakes delivery when keys are missing."""
    sender_email = from_email or settings.EMAIL_FROM_ADDRESS
    sender_name = from_name or settings.EMAIL_FROM_NAME
    preferred = (settings.EMAIL_PROVIDER or "resend").lower()

    if preferred == "resend" and settings.RESEND_API_KEY:
        return _send_via_resend(to_email, subject, body, f"{sender_name} <{sender_email}>")
    if settings.SENDGRID_API_KEY:
        return _send_via_sendgrid(to_email, subject, body, sender_email, sender_name)
    if settings.RESEND_API_KEY:
        return _send_via_resend(to_email, subject, body, f"{sender_name} <{sender_email}>")

    return {
        "success": False,
        "configured": False,
        "provider": "none",
        "message_id": "",
        "error": "Email provider not configured. Add RESEND_API_KEY or SENDGRID_API_KEY in .env to send live emails.",
    }


def _send_via_resend(to_email: str, subject: str, body: str, from_header: str) -> Dict[str, Any]:
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.post(
                "https://api.resend.com/emails",
                headers={
                    "Authorization": f"Bearer {settings.RESEND_API_KEY.strip()}",
                    "Content-Type": "application/json",
                },
                json={
                    "from": from_header,
                    "to": [to_email],
                    "subject": subject,
                    "text": body,
                },
            )
            if resp.status_code in (200, 201):
                return {
                    "success": True,
                    "configured": True,
                    "provider": "resend",
                    "message_id": resp.json().get("id", ""),
                    "error": "",
                }
            return {
                "success": False,
                "configured": True,
                "provider": "resend",
                "message_id": "",
                "error": f"Resend HTTP {resp.status_code}: {resp.text[:250]}",
            }
    except Exception as exc:
        return {"success": False, "configured": True, "provider": "resend", "message_id": "", "error": str(exc)[:250]}


def _send_via_sendgrid(to_email: str, subject: str, body: str, from_email: str, from_name: str) -> Dict[str, Any]:
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.post(
                "https://api.sendgrid.com/v3/mail/send",
                headers={
                    "Authorization": f"Bearer {settings.SENDGRID_API_KEY.strip()}",
                    "Content-Type": "application/json",
                },
                json={
                    "personalizations": [{"to": [{"email": to_email}]}],
                    "from": {"email": from_email, "name": from_name},
                    "subject": subject,
                    "content": [{"type": "text/plain", "value": body}],
                },
            )
            if resp.status_code in (200, 202):
                return {
                    "success": True,
                    "configured": True,
                    "provider": "sendgrid",
                    "message_id": resp.headers.get("X-Message-Id", ""),
                    "error": "",
                }
            return {
                "success": False,
                "configured": True,
                "provider": "sendgrid",
                "message_id": "",
                "error": f"SendGrid HTTP {resp.status_code}: {resp.text[:250]}",
            }
    except Exception as exc:
        return {"success": False, "configured": True, "provider": "sendgrid", "message_id": "", "error": str(exc)[:250]}
