import re
from typing import Any, Dict
import httpx

from app.config import settings


def is_whatsapp_configured() -> bool:
    return bool(
        settings.WHATSAPP_ACCESS_TOKEN
        and settings.WHATSAPP_ACCESS_TOKEN.strip()
        and settings.WHATSAPP_PHONE_NUMBER_ID
        and settings.WHATSAPP_PHONE_NUMBER_ID.strip()
    )


def normalize_phone_e164(phone: str) -> str:
    digits = re.sub(r"\D", "", phone or "")
    return digits


def send_whatsapp_message(to_phone: str, body: str) -> Dict[str, Any]:
    """Send a WhatsApp message via Official Meta WhatsApp Cloud API."""
    if not is_whatsapp_configured():
        return {
            "success": False,
            "configured": False,
            "provider": "meta_whatsapp_cloud",
            "message_id": "",
            "error": "Meta WhatsApp Cloud API not configured. Add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in .env.",
        }

    recipient = normalize_phone_e164(to_phone)
    if len(recipient) < 8:
        return {
            "success": False,
            "configured": True,
            "provider": "meta_whatsapp_cloud",
            "message_id": "",
            "error": "Invalid recipient WhatsApp phone number.",
        }

    url = (
        f"https://graph.facebook.com/{settings.WHATSAPP_API_VERSION}/"
        f"{settings.WHATSAPP_PHONE_NUMBER_ID.strip()}/messages"
    )
    headers = {
        "Authorization": f"Bearer {settings.WHATSAPP_ACCESS_TOKEN.strip()}",
        "Content-Type": "application/json",
    }
    payload = {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": recipient,
        "type": "text",
        "text": {"preview_url": False, "body": body[:4096]},
    }

    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.post(url, headers=headers, json=payload)
            if resp.status_code in (200, 201):
                data = resp.json()
                msgs = data.get("messages") or [{}]
                return {
                    "success": True,
                    "configured": True,
                    "provider": "meta_whatsapp_cloud",
                    "message_id": msgs[0].get("id", ""),
                    "error": "",
                }
            return {
                "success": False,
                "configured": True,
                "provider": "meta_whatsapp_cloud",
                "message_id": "",
                "error": f"WhatsApp Cloud API HTTP {resp.status_code}: {resp.text[:250]}",
            }
    except Exception as exc:
        return {
            "success": False,
            "configured": True,
            "provider": "meta_whatsapp_cloud",
            "message_id": "",
            "error": str(exc)[:250],
        }
