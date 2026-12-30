import re
from typing import Any, Dict, List
from urllib.parse import urlparse

import httpx
from bs4 import BeautifulSoup

EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")
PHONE_RE = re.compile(r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{3,4}")

IGNORED_EMAIL_DOMAINS = {
    "example.com", "sentry.io", "wixpress.com", "schema.org", "w3.org", "gravatar.com"
}


def normalize_url(url: str) -> str:
    url = url.strip()
    if not url:
        return ""
    if not url.startswith(("http://", "https://")):
        url = "https://" + url
    return url


def extract_domain(url: str) -> str:
    parsed = urlparse(normalize_url(url))
    host = parsed.netloc.lower()
    return host.removeprefix("www.")


def scrape_website(url: str, timeout: float = 12.0) -> Dict[str, Any]:
    """Fetch live website HTML and extract real structured metadata, headings, copy, and public contacts."""
    target = normalize_url(url)
    domain = extract_domain(target)
    result: Dict[str, Any] = {
        "url": target,
        "domain": domain,
        "reachable": False,
        "status_code": None,
        "title": "",
        "meta_description": "",
        "og_site_name": "",
        "headings": [],
        "text_excerpt": "",
        "emails": [],
        "phones": [],
        "social_links": [],
        "error": "",
    }

    headers = {
        "User-Agent": "Mozilla/5.0 (compatible; VeloraAIBot/1.0; +https://velora.ai)",
        "Accept": "text/html,application/xhtml+xml",
    }

    try:
        with httpx.Client(follow_redirects=True, timeout=timeout, headers=headers) as client:
            resp = client.get(target)
            result["status_code"] = resp.status_code
            if resp.status_code >= 400:
                result["error"] = f"HTTP {resp.status_code}"
                return result

            result["reachable"] = True
            soup = BeautifulSoup(resp.text, "lxml")

            if soup.title and soup.title.string:
                result["title"] = soup.title.string.strip()[:250]

            meta_desc = soup.find("meta", attrs={"name": "description"}) or soup.find(
                "meta", attrs={"property": "og:description"}
            )
            if meta_desc and meta_desc.get("content"):
                result["meta_description"] = str(meta_desc.get("content")).strip()[:600]

            og_site = soup.find("meta", attrs={"property": "og:site_name"})
            if og_site and og_site.get("content"):
                result["og_site_name"] = str(og_site.get("content")).strip()[:150]

            # Extract headings
            headings: List[str] = []
            for tag in soup.find_all(["h1", "h2", "h3"]):
                txt = tag.get_text(" ", strip=True)
                if txt and len(txt) > 3 and txt not in headings:
                    headings.append(txt[:160])
                if len(headings) >= 15:
                    break
            result["headings"] = headings

            # Social links
            socials: List[str] = []
            for a in soup.find_all("a", href=True):
                href = str(a["href"])
                if any(s in href.lower() for s in ("linkedin.com", "twitter.com", "x.com", "instagram.com", "facebook.com")):
                    if href not in socials:
                        socials.append(href)
            result["social_links"] = socials[:10]

            # Clean script/style tags for text extraction
            for s in soup(["script", "style", "noscript", "svg"]):
                s.decompose()
            body_text = " ".join(soup.get_text(" ", strip=True).split())
            result["text_excerpt"] = body_text[:3500]

            # Extract public emails from mailto and body text
            emails_found = set()
            for a in soup.find_all("a", href=True):
                href = str(a["href"])
                if href.lower().startswith("mailto:"):
                    addr = href[7:].split("?")[0].strip().lower()
                    if EMAIL_RE.fullmatch(addr):
                        emails_found.add(addr)
            for match in EMAIL_RE.findall(body_text):
                addr = match.lower()
                dom = addr.split("@")[-1]
                if dom not in IGNORED_EMAIL_DOMAINS and not addr.endswith((".png", ".jpg", ".svg", ".webp")):
                    emails_found.add(addr)
            result["emails"] = sorted(emails_found)[:10]

            # Extract public phones from tel: links
            phones_found = set()
            for a in soup.find_all("a", href=True):
                href = str(a["href"])
                if href.lower().startswith("tel:"):
                    num = href[4:].strip()
                    if len(re.sub(r"\D", "", num)) >= 7:
                        phones_found.add(num)
            result["phones"] = sorted(phones_found)[:5]

    except Exception as exc:
        result["error"] = str(exc)[:300]

    return result
