import csv
import hashlib
import io
import time
from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from openpyxl import Workbook
from pydantic import BaseModel
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.credits import deduct_credits, get_credit_cost, log_api_usage
from app.database import get_db
from app.integrations.enrichment import enrich_company_apollo, enrich_domain_hunter, verify_email_address
from app.integrations.google_places import (
    is_google_places_configured,
    search_google_places,
    search_openstreetmap_businesses,
)
from app.integrations.groq_ai import score_lead_with_ai
from app.integrations.web_scraper import extract_domain, scrape_website
from app.models import ICPProfile, Lead, LeadNote, User

router = APIRouter(prefix="/api/leads", tags=["Leads & CRM"])


class DiscoverLeadsRequest(BaseModel):
    industry: str = ""
    business_category: str = ""
    location: str = ""
    company_size: str = ""
    keywords: str = ""
    website: str = ""
    decision_maker_role: str = ""
    icp_id: Optional[int] = None
    source: str = "google_places"  # google_places | openstreetmap
    max_results: int = 12
    enrich_websites: bool = True


class LeadCreateRequest(BaseModel):
    business_name: str
    website: str = ""
    email: str = ""
    phone: str = ""
    whatsapp_number: str = ""
    location: str = ""
    industry: str = ""
    business_category: str = ""
    company_size: str = ""
    decision_maker_name: str = ""
    decision_maker_role: str = ""
    company_info: str = ""
    source: str = "manual"
    tags: List[str] = []


class LeadUpdateRequest(BaseModel):
    business_name: Optional[str] = None
    website: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    whatsapp_number: Optional[str] = None
    location: Optional[str] = None
    industry: Optional[str] = None
    business_category: Optional[str] = None
    company_size: Optional[str] = None
    decision_maker_name: Optional[str] = None
    decision_maker_role: Optional[str] = None
    company_info: Optional[str] = None
    status: Optional[str] = None
    tags: Optional[List[str]] = None
    follow_up_at: Optional[datetime] = None


class NoteCreateRequest(BaseModel):
    content: str


class BulkActionRequest(BaseModel):
    lead_ids: List[int]
    action: str  # update_status | add_tag | delete | rescore
    value: str = ""


def compute_duplicate_hash(business_name: str, website: str, email: str) -> str:
    dom = extract_domain(website) if website else ""
    key = dom or (email.strip().lower() if email else "") or business_name.strip().lower()
    return hashlib.sha256(key.encode("utf-8")).hexdigest()[:24]


def serialize_lead(lead: Lead) -> Dict[str, Any]:
    return {
        "id": lead.id,
        "icp_id": lead.icp_id,
        "business_name": lead.business_name,
        "website": lead.website,
        "email": lead.email,
        "email_verified": lead.email_verified,
        "phone": lead.phone,
        "whatsapp_number": lead.whatsapp_number,
        "location": lead.location,
        "industry": lead.industry,
        "business_category": lead.business_category,
        "company_size": lead.company_size,
        "decision_maker_name": lead.decision_maker_name,
        "decision_maker_role": lead.decision_maker_role,
        "company_info": lead.company_info,
        "source": lead.source,
        "source_url": lead.source_url,
        "score": lead.score,
        "score_reasons": lead.score_reasons or [],
        "status": lead.status,
        "tags": lead.tags or [],
        "follow_up_at": lead.follow_up_at.isoformat() if lead.follow_up_at else None,
        "created_at": lead.created_at.isoformat(),
        "updated_at": lead.updated_at.isoformat() if lead.updated_at else None,
    }


@router.post("/discover")
def discover_leads(
    payload: DiscoverLeadsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    start = time.time()
    query_parts = [p for p in [payload.keywords, payload.business_category, payload.industry] if p.strip()]
    query = " ".join(query_parts).strip()

    # If user gave a specific website, scrape that real business directly
    if payload.website.strip() and not query:
        scraped = scrape_website(payload.website.strip())
        if not scraped.get("reachable"):
            return {
                "provider": "website_scraper",
                "configured": True,
                "saved_count": 0,
                "skipped_duplicates": 0,
                "leads": [],
                "message": f"Could not reach {payload.website}: {scraped.get('error', 'unreachable')}",
            }
        raw_leads = [
            {
                "business_name": scraped.get("og_site_name") or scraped.get("title") or scraped.get("domain"),
                "website": scraped.get("url"),
                "email": (scraped.get("emails") or [""])[0],
                "phone": (scraped.get("phones") or [""])[0],
                "whatsapp_number": (scraped.get("phones") or [""])[0],
                "location": payload.location,
                "industry": payload.industry,
                "business_category": payload.business_category,
                "company_size": payload.company_size,
                "decision_maker_role": payload.decision_maker_role,
                "company_info": scraped.get("meta_description", ""),
                "source": "website_scraper",
                "source_url": scraped.get("url", ""),
            }
        ]
        provider_used = "website_scraper"
        provider_msg = "Extracted real business profile from website."
    else:
        if not query:
            raise HTTPException(status_code=400, detail="Enter an industry, business category, keyword, or website URL.")

        if payload.source == "google_places":
            if not is_google_places_configured():
                return {
                    "provider": "google_places",
                    "configured": False,
                    "missing_env_vars": ["GOOGLE_PLACES_API_KEY"],
                    "saved_count": 0,
                    "skipped_duplicates": 0,
                    "leads": [],
                    "message": (
                        "GOOGLE_PLACES_API_KEY is not configured in .env. "
                        "Add your Google Places API key to discover verified businesses via Google Places, "
                        "or switch the source selector to OpenStreetMap (free public directory) or import your own CSV."
                    ),
                }
            res = search_google_places(
                query=query,
                location=payload.location,
                max_results=payload.max_results,
                enrich_websites=payload.enrich_websites,
            )
        else:
            res = search_openstreetmap_businesses(
                query=query,
                location=payload.location,
                max_results=payload.max_results,
                enrich_websites=payload.enrich_websites,
            )

        raw_leads = res.get("leads", [])
        provider_used = res.get("provider", payload.source)
        provider_msg = res.get("message", "")

    cost = get_credit_cost(db, "credit_cost_lead_discovery") if raw_leads else 0
    if cost > 0:
        deduct_credits(db, current_user, cost, f"Lead discovery ({provider_used}): {query or payload.website}")

    icp_dict = None
    if payload.icp_id:
        icp = db.query(ICPProfile).filter(ICPProfile.id == payload.icp_id, ICPProfile.user_id == current_user.id).first()
        if icp:
            icp_dict = {"industries": icp.industries, "locations": icp.locations, "keywords": icp.keywords}

    saved: List[Lead] = []
    skipped_dups = 0

    for item in raw_leads:
        bname = (item.get("business_name") or "").strip()
        if not bname:
            continue
        dup_hash = compute_duplicate_hash(bname, item.get("website", ""), item.get("email", ""))
        exists = (
            db.query(Lead)
            .filter(Lead.user_id == current_user.id, Lead.duplicate_hash == dup_hash)
            .first()
        )
        if exists:
            skipped_dups += 1
            continue

        lead_data = {
            "business_name": bname,
            "website": item.get("website", ""),
            "email": item.get("email", ""),
            "phone": item.get("phone", ""),
            "whatsapp_number": item.get("whatsapp_number", item.get("phone", "")),
            "location": item.get("location", payload.location),
            "industry": payload.industry or item.get("industry", ""),
            "business_category": item.get("business_category", payload.business_category),
            "company_size": payload.company_size,
            "decision_maker_role": payload.decision_maker_role,
            "company_info": item.get("company_info", ""),
        }
        scored = score_lead_with_ai(lead_data, icp_dict)

        lead = Lead(
            user_id=current_user.id,
            icp_id=payload.icp_id,
            business_name=lead_data["business_name"],
            website=lead_data["website"],
            email=lead_data["email"],
            phone=lead_data["phone"],
            whatsapp_number=lead_data["whatsapp_number"],
            location=lead_data["location"],
            industry=lead_data["industry"],
            business_category=lead_data["business_category"],
            company_size=lead_data["company_size"],
            decision_maker_role=lead_data["decision_maker_role"],
            company_info=lead_data["company_info"],
            source=item.get("source", provider_used),
            source_url=item.get("source_url", ""),
            score=scored["score"],
            score_reasons=scored["reasons"],
            duplicate_hash=dup_hash,
        )
        db.add(lead)
        db.flush()
        saved.append(lead)

    log_api_usage(
        db,
        user_id=current_user.id,
        provider=provider_used,
        endpoint="/api/leads/discover",
        credits_used=cost,
        status_code=200,
        start_time=start,
    )
    db.commit()

    return {
        "provider": provider_used,
        "configured": True,
        "saved_count": len(saved),
        "skipped_duplicates": skipped_dups,
        "leads": [serialize_lead(l) for l in saved],
        "message": provider_msg,
    }


@router.get("")
def list_leads(
    q: str = Query(default=""),
    status: str = Query(default=""),
    industry: str = Query(default=""),
    location: str = Query(default=""),
    tag: str = Query(default=""),
    min_score: int = Query(default=0, ge=0, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Lead).filter(Lead.user_id == current_user.id)
    if q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Lead.business_name.ilike(like),
                Lead.email.ilike(like),
                Lead.website.ilike(like),
                Lead.location.ilike(like),
                Lead.decision_maker_name.ilike(like),
            )
        )
    if status.strip():
        query = query.filter(Lead.status == status.strip())
    if industry.strip():
        query = query.filter(Lead.industry.ilike(f"%{industry.strip()}%"))
    if location.strip():
        query = query.filter(Lead.location.ilike(f"%{location.strip()}%"))
    if min_score > 0:
        query = query.filter(Lead.score >= min_score)

    rows = query.order_by(Lead.score.desc(), Lead.created_at.desc()).limit(500).all()
    if tag.strip():
        t = tag.strip().lower()
        rows = [r for r in rows if any(t == str(x).lower() for x in (r.tags or []))]
    return [serialize_lead(r) for r in rows]


@router.post("", status_code=201)
def create_lead(
    payload: LeadCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    dup_hash = compute_duplicate_hash(payload.business_name, payload.website, payload.email)
    existing = db.query(Lead).filter(Lead.user_id == current_user.id, Lead.duplicate_hash == dup_hash).first()
    if existing:
        raise HTTPException(
            status_code=409,
            detail=f"Duplicate lead detected: '{existing.business_name}' (ID #{existing.id}) already exists in your CRM.",
        )

    scored = score_lead_with_ai(payload.model_dump())
    lead = Lead(
        user_id=current_user.id,
        business_name=payload.business_name.strip(),
        website=payload.website.strip(),
        email=payload.email.strip().lower(),
        phone=payload.phone.strip(),
        whatsapp_number=(payload.whatsapp_number or payload.phone).strip(),
        location=payload.location.strip(),
        industry=payload.industry.strip(),
        business_category=payload.business_category.strip(),
        company_size=payload.company_size.strip(),
        decision_maker_name=payload.decision_maker_name.strip(),
        decision_maker_role=payload.decision_maker_role.strip(),
        company_info=payload.company_info.strip(),
        source=payload.source or "manual",
        score=scored["score"],
        score_reasons=scored["reasons"],
        tags=payload.tags,
        duplicate_hash=dup_hash,
    )
    db.add(lead)
    db.commit()
    db.refresh(lead)
    return serialize_lead(lead)


@router.post("/import-csv")
async def import_leads_csv(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    raw = await file.read()
    text = raw.decode("utf-8-sig", errors="ignore")
    reader = csv.DictReader(io.StringIO(text))
    imported = 0
    duplicates = 0

    for row in reader:
        norm = {k.strip().lower(): (v or "").strip() for k, v in row.items() if k}
        bname = norm.get("business_name") or norm.get("company") or norm.get("name") or ""
        if not bname:
            continue
        website = norm.get("website") or norm.get("domain") or ""
        email = (norm.get("email") or "").lower()
        dup_hash = compute_duplicate_hash(bname, website, email)
        if db.query(Lead).filter(Lead.user_id == current_user.id, Lead.duplicate_hash == dup_hash).first():
            duplicates += 1
            continue

        lead_dict = {
            "business_name": bname,
            "website": website,
            "email": email,
            "phone": norm.get("phone", ""),
            "whatsapp_number": norm.get("whatsapp", norm.get("phone", "")),
            "location": norm.get("location", norm.get("city", "")),
            "industry": norm.get("industry", ""),
            "business_category": norm.get("category", norm.get("business_category", "")),
            "company_size": norm.get("company_size", ""),
            "decision_maker_name": norm.get("decision_maker", norm.get("contact_name", "")),
            "decision_maker_role": norm.get("role", norm.get("title", "")),
            "company_info": norm.get("notes", norm.get("company_info", "")),
        }
        scored = score_lead_with_ai(lead_dict)
        db.add(
            Lead(
                user_id=current_user.id,
                **lead_dict,
                source="csv_import",
                score=scored["score"],
                score_reasons=scored["reasons"],
                duplicate_hash=dup_hash,
            )
        )
        imported += 1

    db.commit()
    return {"imported": imported, "duplicates_skipped": duplicates}


@router.get("/export/csv")
def export_leads_csv(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    leads = db.query(Lead).filter(Lead.user_id == current_user.id).order_by(Lead.score.desc()).all()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "ID", "Business Name", "Website", "Email", "Email Status", "Phone",
            "Location", "Industry", "Category", "Decision Maker", "Role",
            "Score", "Status", "Tags", "Source",
        ]
    )
    for l in leads:
        writer.writerow(
            [
                l.id, l.business_name, l.website, l.email, l.email_verified, l.phone,
                l.location, l.industry, l.business_category, l.decision_maker_name,
                l.decision_maker_role, l.score, l.status, ", ".join(l.tags or []), l.source,
            ]
        )
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=velora_leads.csv"},
    )


@router.get("/export/xlsx")
def export_leads_xlsx(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    leads = db.query(Lead).filter(Lead.user_id == current_user.id).order_by(Lead.score.desc()).all()
    wb = Workbook()
    ws = wb.active
    ws.title = "Velora Leads"
    ws.append(
        [
            "ID", "Business Name", "Website", "Email", "Email Status", "Phone",
            "Location", "Industry", "Category", "Decision Maker", "Role",
            "Score", "Status", "Tags", "Source",
        ]
    )
    for l in leads:
        ws.append(
            [
                l.id, l.business_name, l.website, l.email, l.email_verified, l.phone,
                l.location, l.industry, l.business_category, l.decision_maker_name,
                l.decision_maker_role, l.score, l.status, ", ".join(l.tags or []), l.source,
            ]
        )
    out = io.BytesIO()
    wb.save(out)
    out.seek(0)
    return StreamingResponse(
        out,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=velora_leads.xlsx"},
    )


@router.get("/duplicates")
def find_duplicates(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    leads = db.query(Lead).filter(Lead.user_id == current_user.id).all()
    by_name: Dict[str, List[Dict[str, Any]]] = {}
    for l in leads:
        key = l.business_name.strip().lower()
        by_name.setdefault(key, []).append(serialize_lead(l))
    dups = [group for group in by_name.values() if len(group) > 1]
    return {"duplicate_groups": dups, "total_duplicate_groups": len(dups)}


@router.post("/bulk-action")
def bulk_action(
    payload: BulkActionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    leads = (
        db.query(Lead)
        .filter(Lead.user_id == current_user.id, Lead.id.in_(payload.lead_ids))
        .all()
    )
    if not leads:
        raise HTTPException(status_code=404, detail="No matching leads found")

    affected = 0
    for l in leads:
        if payload.action == "update_status" and payload.value:
            l.status = payload.value
            affected += 1
        elif payload.action == "add_tag" and payload.value:
            tags = list(l.tags or [])
            if payload.value not in tags:
                tags.append(payload.value)
                l.tags = tags
            affected += 1
        elif payload.action == "delete":
            db.delete(l)
            affected += 1
        elif payload.action == "rescore":
            sc = score_lead_with_ai(serialize_lead(l))
            l.score = sc["score"]
            l.score_reasons = sc["reasons"]
            affected += 1

    db.commit()
    return {"action": payload.action, "affected": affected}


@router.get("/{lead_id}")
def get_lead(lead_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    lead = db.query(Lead).filter(Lead.id == lead_id, Lead.user_id == current_user.id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    data = serialize_lead(lead)
    data["notes"] = [
        {"id": n.id, "content": n.content, "created_at": n.created_at.isoformat()}
        for n in sorted(lead.notes, key=lambda x: x.created_at, reverse=True)
    ]
    return data


@router.patch("/{lead_id}")
def update_lead(
    lead_id: int,
    payload: LeadUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lead = db.query(Lead).filter(Lead.id == lead_id, Lead.user_id == current_user.id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(lead, field, val)
    db.commit()
    db.refresh(lead)
    return serialize_lead(lead)


@router.delete("/{lead_id}")
def delete_lead(lead_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    lead = db.query(Lead).filter(Lead.id == lead_id, Lead.user_id == current_user.id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    db.delete(lead)
    db.commit()
    return {"deleted": True}


@router.post("/{lead_id}/score")
def rescore_lead(lead_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    lead = db.query(Lead).filter(Lead.id == lead_id, Lead.user_id == current_user.id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    cost = get_credit_cost(db, "credit_cost_lead_scoring")
    deduct_credits(db, current_user, cost, f"AI Lead Scoring: {lead.business_name}")
    sc = score_lead_with_ai(serialize_lead(lead))
    lead.score = sc["score"]
    lead.score_reasons = sc["reasons"]
    db.commit()
    db.refresh(lead)
    return serialize_lead(lead)


@router.post("/{lead_id}/verify-email")
def verify_lead_email(lead_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    lead = db.query(Lead).filter(Lead.id == lead_id, Lead.user_id == current_user.id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    if not lead.email:
        raise HTTPException(status_code=400, detail="Lead has no email address to verify.")
    res = verify_email_address(lead.email)
    lead.email_verified = res["status"]
    db.commit()
    return res


@router.post("/{lead_id}/enrich")
def enrich_lead(lead_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    lead = db.query(Lead).filter(Lead.id == lead_id, Lead.user_id == current_user.id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    if not lead.website:
        raise HTTPException(status_code=400, detail="Lead needs a website URL for domain enrichment.")
    domain = extract_domain(lead.website)

    enriched_sources = []
    scraped = scrape_website(lead.website)
    if scraped.get("reachable"):
        enriched_sources.append("website_scraper")
        if not lead.email and scraped.get("emails"):
            lead.email = scraped["emails"][0]
        if not lead.phone and scraped.get("phones"):
            lead.phone = scraped["phones"][0]
        if not lead.company_info and scraped.get("meta_description"):
            lead.company_info = scraped["meta_description"]

    hunter = enrich_domain_hunter(domain)
    if hunter.get("configured") and hunter.get("emails"):
        enriched_sources.append("hunter")
        top = hunter["emails"][0]
        if not lead.email and top.get("email"):
            lead.email = top["email"]
        if not lead.decision_maker_name and (top.get("first_name") or top.get("last_name")):
            lead.decision_maker_name = f"{top.get('first_name', '')} {top.get('last_name', '')}".strip()
        if not lead.decision_maker_role and top.get("position"):
            lead.decision_maker_role = top["position"]

    apollo = enrich_company_apollo(domain)
    if apollo.get("configured") and not apollo.get("error"):
        enriched_sources.append("apollo")
        if not lead.industry and apollo.get("industry"):
            lead.industry = apollo["industry"]
        if not lead.company_size and apollo.get("estimated_num_employees"):
            lead.company_size = str(apollo["estimated_num_employees"])
        if not lead.company_info and apollo.get("short_description"):
            lead.company_info = apollo["short_description"]

    sc = score_lead_with_ai(serialize_lead(lead))
    lead.score = sc["score"]
    lead.score_reasons = sc["reasons"]
    db.commit()
    db.refresh(lead)
    return {"lead": serialize_lead(lead), "enriched_sources": enriched_sources, "hunter": hunter, "apollo": apollo}


@router.post("/{lead_id}/notes", status_code=201)
def add_note(
    lead_id: int,
    payload: NoteCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lead = db.query(Lead).filter(Lead.id == lead_id, Lead.user_id == current_user.id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    note = LeadNote(lead_id=lead.id, user_id=current_user.id, content=payload.content.strip())
    db.add(note)
    db.commit()
    db.refresh(note)
    return {"id": note.id, "content": note.content, "created_at": note.created_at.isoformat()}
