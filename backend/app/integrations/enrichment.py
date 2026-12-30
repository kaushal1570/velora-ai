import re
from typing import Any, Dict

import httpx

from app.config import settings

EMAIL_SYNTAX_RE = re.compile(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$")


def verify_email_address(email: str) -> Dict[str, Any]:
    """Verify email via Hunter.io or Abstract Email API when configured; otherwise syntax check."""
    email = (email or "").strip().lower()
    if not email or not EMAIL_SYNTAX_RE.match(email):
        return {"email": email, "status": "invalid", "provider": "syntax", "details": "Invalid email format"}

    if settings.HUNTER_API_KEY:
        try:
            with httpx.Client(timeout=12.0) as client:
                r = client.get(
                    "https://api.hunter.io/v2/email-verifier",
                    params={"email": email, "api_key": settings.HUNTER_API_KEY.strip()},
                )
                if r.status_code == 200:
                    data = r.json().get("data", {})
                    st = data.get("status", "unknown")
                    mapped = "verified" if st == "valid" else ("risky" if st in ("accept_all", "webmail") else "invalid")
                    return {"email": email, "status": mapped, "provider": "hunter", "score": data.get("score"), "details": st}
        except Exception as exc:
            return {"email": email, "status": "unverified", "provider": "hunter", "details": str(exc)[:200]}

    if settings.ABSTRACT_EMAIL_API_KEY:
        try:
            with httpx.Client(timeout=12.0) as client:
                r = client.get(
                    "https://emailvalidation.abstractapi.com/v1/",
                    params={"api_key": settings.ABSTRACT_EMAIL_API_KEY.strip(), "email": email},
                )
                if r.status_code == 200:
                    data = r.json()
                    deliv = data.get("deliverability", "UNKNOWN")
                    mapped = "verified" if deliv == "DELIVERABLE" else ("invalid" if deliv == "UNDELIVERABLE" else "risky")
                    return {"email": email, "status": mapped, "provider": "abstract", "details": deliv}
        except Exception as exc:
            return {"email": email, "status": "unverified", "provider": "abstract", "details": str(exc)[:200]}

    return {
        "email": email,
        "status": "unverified",
        "provider": "syntax_only",
        "details": "Valid email syntax. Configure HUNTER_API_KEY or ABSTRACT_EMAIL_API_KEY for SMTP/MX verification.",
    }


def enrich_domain_hunter(domain: str) -> Dict[str, Any]:
    """Enrich a business domain using Hunter.io Domain Search API."""
    if not settings.HUNTER_API_KEY:
        return {"configured": False, "provider": "hunter", "emails": [], "error": "HUNTER_API_KEY not configured"}
    try:
        with httpx.Client(timeout=15.0) as client:
            r = client.get(
                "https://api.hunter.io/v2/domain-search",
                params={"domain": domain, "api_key": settings.HUNTER_API_KEY.strip(), "limit": 5},
            )
            if r.status_code == 200:
                data = r.json().get("data", {})
                return {
                    "configured": True,
                    "provider": "hunter",
                    "organization": data.get("organization", ""),
                    "emails": [
                        {
                            "email": e.get("value"),
                            "first_name": e.get("first_name", ""),
                            "last_name": e.get("last_name", ""),
                            "position": e.get("position", ""),
                            "confidence": e.get("confidence", 0),
                        }
                        for e in data.get("emails", [])
                    ],
                }
            return {"configured": True, "provider": "hunter", "emails": [], "error": f"HTTP {r.status_code}"}
    except Exception as exc:
        return {"configured": True, "provider": "hunter", "emails": [], "error": str(exc)[:200]}


def enrich_company_apollo(domain: str) -> Dict[str, Any]:
    """Enrich company metadata via Apollo.io Organization Enrichment API."""
    if not settings.APOLLO_API_KEY:
        return {"configured": False, "provider": "apollo", "error": "APOLLO_API_KEY not configured"}
    try:
        with httpx.Client(timeout=15.0) as client:
            r = client.get(
                "https://api.apollo.io/api/v1/organizations/enrich",
                params={"domain": domain},
                headers={"X-Api-Key": settings.APOLLO_API_KEY.strip()},
            )
            if r.status_code == 200:
                org = r.json().get("organization") or {}
                return {
                    "configured": True,
                    "provider": "apollo",
                    "name": org.get("name", ""),
                    "industry": org.get("industry", ""),
                    "estimated_num_employees": org.get("estimated_num_employees"),
                    "short_description": org.get("short_description", ""),
                    "linkedin_url": org.get("linkedin_url", ""),
                }
            return {"configured": True, "provider": "apollo", "error": f"HTTP {r.status_code}"}
    except Exception as exc:
        return {"configured": True, "provider": "apollo", "error": str(exc)[:200]}
