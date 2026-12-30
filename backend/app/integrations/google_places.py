from typing import Any, Dict, List
import httpx

from app.config import settings
from app.integrations.web_scraper import scrape_website

PLACES_TEXT_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText"
OVERPASS_API_URL = "https://overpass-api.de/api/interpreter"
NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search"


def is_google_places_configured() -> bool:
    return bool(settings.GOOGLE_PLACES_API_KEY and settings.GOOGLE_PLACES_API_KEY.strip())


def search_google_places(
    query: str,
    location: str = "",
    max_results: int = 15,
    enrich_websites: bool = True,
) -> Dict[str, Any]:
    """Discover real businesses using Google Places API (New Text Search)."""
    if not is_google_places_configured():
        return {
            "configured": False,
            "provider": "google_places",
            "leads": [],
            "message": "GOOGLE_PLACES_API_KEY is not configured. Add it to .env to enable Google Places business discovery.",
        }

    text_query = f"{query} in {location}".strip() if location else query.strip()
    headers = {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": settings.GOOGLE_PLACES_API_KEY.strip(),
        "X-Goog-FieldMask": (
            "places.displayName,places.formattedAddress,places.websiteUri,"
            "places.internationalPhoneNumber,places.nationalPhoneNumber,"
            "places.primaryTypeDisplayName,places.googleMapsUri,places.rating,places.userRatingCount"
        ),
    }
    payload = {
        "textQuery": text_query,
        "pageSize": min(max(1, max_results), 20),
    }

    try:
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(PLACES_TEXT_SEARCH_URL, headers=headers, json=payload)
            if resp.status_code != 200:
                return {
                    "configured": True,
                    "provider": "google_places",
                    "leads": [],
                    "message": f"Google Places API error {resp.status_code}: {resp.text[:300]}",
                }

            places = resp.json().get("places", [])
            results: List[Dict[str, Any]] = []
            for p in places:
                name = (p.get("displayName") or {}).get("text", "").strip()
                if not name:
                    continue
                website = p.get("websiteUri", "")
                phone = p.get("internationalPhoneNumber") or p.get("nationalPhoneNumber") or ""
                category = (p.get("primaryTypeDisplayName") or {}).get("text", "")
                rating = p.get("rating")
                rating_count = p.get("userRatingCount")
                info = f"Google Rating: {rating} ({rating_count} reviews)" if rating else ""

                email = ""
                if enrich_websites and website:
                    scraped = scrape_website(website, timeout=6.0)
                    if scraped.get("emails"):
                        email = scraped["emails"][0]
                    if not info and scraped.get("meta_description"):
                        info = scraped["meta_description"][:300]

                results.append(
                    {
                        "business_name": name,
                        "website": website,
                        "email": email,
                        "phone": phone,
                        "whatsapp_number": phone,
                        "location": p.get("formattedAddress", location),
                        "business_category": category,
                        "company_info": info,
                        "source": "google_places",
                        "source_url": p.get("googleMapsUri", ""),
                    }
                )

            return {
                "configured": True,
                "provider": "google_places",
                "leads": results,
                "message": f"Found {len(results)} real businesses via Google Places API.",
            }
    except Exception as exc:
        return {
            "configured": True,
            "provider": "google_places",
            "leads": [],
            "message": f"Google Places request failed: {str(exc)[:250]}",
        }


def search_openstreetmap_businesses(
    query: str,
    location: str = "",
    max_results: int = 10,
    enrich_websites: bool = False,
) -> Dict[str, Any]:
    """Discover real public businesses via OpenStreetMap Nominatim (no API key required, 100% real data)."""
    q = f"{query} {location}".strip()
    if not q:
        return {"configured": True, "provider": "openstreetmap", "leads": [], "message": "Empty search query."}

    headers = {"User-Agent": "VeloraAI-LeadDiscovery/1.0 (https://velora.ai)"}
    params = {
        "q": q,
        "format": "jsonv2",
        "addressdetails": 1,
        "extratags": 1,
        "limit": min(max(1, max_results), 20),
    }

    try:
        with httpx.Client(timeout=15.0, headers=headers) as client:
            resp = client.get(NOMINATIM_SEARCH_URL, params=params)
            if resp.status_code != 200:
                return {
                    "configured": True,
                    "provider": "openstreetmap",
                    "leads": [],
                    "message": f"OpenStreetMap returned HTTP {resp.status_code}",
                }
            items = resp.json()
            leads: List[Dict[str, Any]] = []
            for item in items:
                extratags = item.get("extratags") or {}
                name = item.get("name") or item.get("display_name", "").split(",")[0].strip()
                if not name:
                    continue
                website = extratags.get("website") or extratags.get("contact:website") or ""
                email = extratags.get("email") or extratags.get("contact:email") or ""
                phone = extratags.get("phone") or extratags.get("contact:phone") or ""
                if enrich_websites and website and not email:
                    scraped = scrape_website(website, timeout=5.0)
                    if scraped.get("emails"):
                        email = scraped["emails"][0]

                leads.append(
                    {
                        "business_name": name[:250],
                        "website": website,
                        "email": email,
                        "phone": phone,
                        "whatsapp_number": phone,
                        "location": item.get("display_name", location)[:250],
                        "business_category": item.get("type") or item.get("category") or "",
                        "company_info": f"OSM {item.get('category', 'place')}/{item.get('type', '')}",
                        "source": "openstreetmap",
                        "source_url": f"https://www.openstreetmap.org/{item.get('osm_type', 'node')}/{item.get('osm_id', '')}",
                    }
                )
            return {
                "configured": True,
                "provider": "openstreetmap",
                "leads": leads,
                "message": f"Found {len(leads)} real public places via OpenStreetMap.",
            }
    except Exception as exc:
        return {
            "configured": True,
            "provider": "openstreetmap",
            "leads": [],
            "message": f"OpenStreetMap lookup error: {str(exc)[:250]}",
        }
