import time
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.auth import get_current_user, get_optional_user
from app.credits import deduct_credits, get_credit_cost, log_api_usage
from app.database import get_db
from app.integrations.groq_ai import (
    ai_assistant_chat,
    analyze_website_with_ai,
    generate_icp_with_ai,
    is_groq_configured,
    personalize_outreach_with_ai,
)
from app.integrations.web_scraper import extract_domain, normalize_url, scrape_website
from app.models import ICPProfile, Lead, User, WebsiteAnalysis

router = APIRouter(prefix="/api/ai", tags=["AI Intelligence"])


class WebsiteAnalyzeRequest(BaseModel):
    url: str


class GenerateICPRequest(BaseModel):
    analysis_id: Optional[int] = None
    business_description: str = ""
    ideal_customer_hint: str = ""
    geography: str = ""


class PersonalizeRequest(BaseModel):
    sender_offer: str = ""


class AssistantMessage(BaseModel):
    role: str
    content: str


class AssistantRequest(BaseModel):
    messages: List[AssistantMessage]


@router.get("/quick-lookup")
def quick_lookup(domain: str = Query(..., min_length=3)):
    """Fast live metadata lookup for Explee-style hero search bar autocomplete dropdown."""
    clean_domain = extract_domain(domain)
    if not clean_domain or "." not in clean_domain:
        raise HTTPException(status_code=400, detail="Invalid domain")

    scraped = scrape_website(clean_domain, timeout=5.0)
    raw_title = scraped.get("og_site_name") or (scraped.get("title", "").split("|")[0].split("-")[0].strip())
    fallback_name = clean_domain.split(".")[0].replace("-", " ").title()
    company_name = (raw_title or fallback_name)[:80]
    description = (
        scraped.get("meta_description")
        or (scraped.get("headings")[0] if scraped.get("headings") else "")
        or f"Explore {company_name} positioning, ICP segments, and outbound campaigns"
    )[:180]

    return {
        "domain": clean_domain,
        "url": scraped.get("url") or f"https://{clean_domain}",
        "company_name": company_name,
        "description": description,
        "favicon": f"https://www.google.com/s2/favicons?domain={clean_domain}&sz=64",
        "reachable": scraped.get("reachable", False),
    }


@router.post("/explore")
def explore_company(
    payload: WebsiteAnalyzeRequest,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    """Full Explee-style post-URL pipeline: live website analysis + ICP segments + sample outreach."""
    start = time.time()
    url = normalize_url(payload.url)
    domain = extract_domain(url)
    if not domain or "." not in domain:
        raise HTTPException(status_code=400, detail="Please enter a valid website URL (e.g., aspiroliving.com).")

    scraped = scrape_website(url, timeout=10.0)
    analysis = analyze_website_with_ai(url, scraped)
    icp = generate_icp_with_ai(
        business_summary=analysis.get("summary", ""),
        products_services=analysis.get("products_services", []),
        target_hint=", ".join((analysis.get("target_market") or {}).get("primary_segments", [])),
        geography_hint=(analysis.get("target_market") or {}).get("geography", ""),
    )

    sample_lead = {
        "business_name": (icp.get("business_categories") or ["Target Business"])[0],
        "location": (icp.get("locations") or ["Your Target Region"])[0],
        "industry": (icp.get("industries") or ["B2B"])[0],
        "decision_maker_name": "Alex",
        "decision_maker_role": (icp.get("decision_makers") or ["Founder"])[0],
    }
    sample_outreach = personalize_outreach_with_ai(
        lead=sample_lead,
        sender_company=analysis.get("company_name") or domain,
        sender_offer=analysis.get("value_proposition") or analysis.get("summary") or f"solutions from {domain}",
    )

    # Build scored ICP segments table like Explee's "Figures out who buys it"
    industries = icp.get("industries") or ["Target Segment"]
    dms = icp.get("decision_makers") or ["Founder / CEO"]
    sizes = icp.get("company_sizes") or ["11-50 employees"]
    segments = []
    for idx, ind in enumerate(industries[:6]):
        segments.append(
            {
                "segment": ind,
                "decision_maker": dms[idx % len(dms)],
                "company_size": sizes[idx % len(sizes)],
                "fit_score": max(72, 95 - idx * 4),
            }
        )

    record = WebsiteAnalysis(
        user_id=current_user.id if current_user else None,
        url=url,
        company_name=analysis.get("company_name", ""),
        summary=analysis.get("summary", ""),
        products_services=analysis.get("products_services", []),
        target_market=analysis.get("target_market", {}),
        competitors=analysis.get("competitors", []),
        positioning=analysis.get("positioning", ""),
        value_proposition=analysis.get("value_proposition", ""),
        keywords=analysis.get("keywords", []),
        raw_metadata={
            "reachable": scraped.get("reachable"),
            "status_code": scraped.get("status_code"),
            "title": scraped.get("title"),
            "emails_found": scraped.get("emails", []),
            "phones_found": scraped.get("phones", []),
            "social_links": scraped.get("social_links", []),
        },
        ai_provider=analysis.get("ai_provider", "html_extractor"),
        status="completed",
    )
    db.add(record)
    log_api_usage(
        db,
        user_id=current_user.id if current_user else None,
        provider=record.ai_provider,
        endpoint="/api/ai/explore",
        credits_used=0,
        status_code=200,
        start_time=start,
    )
    db.commit()
    db.refresh(record)

    return {
        "analysis_id": record.id,
        "domain": domain,
        "url": url,
        "favicon": f"https://www.google.com/s2/favicons?domain={domain}&sz=64",
        "company_name": record.company_name or domain,
        "summary": record.summary,
        "highlights": analysis.get("highlights", []),
        "competitor_search_queries": analysis.get("competitor_search_queries", []),
        "products_services": record.products_services,
        "target_market": record.target_market,
        "competitors": record.competitors,
        "positioning": record.positioning,
        "value_proposition": record.value_proposition,
        "keywords": record.keywords,
        "raw_metadata": record.raw_metadata,
        "ai_provider": record.ai_provider,
        "groq_configured": is_groq_configured(),
        "icp": icp,
        "segments": segments,
        "sample_outreach": sample_outreach,
    }


class ExploreLeadsRequest(BaseModel):
    query: str
    location: str = ""
    max_results: int = 8


@router.post("/explore-leads")
def explore_real_leads(payload: ExploreLeadsRequest):
    """Public real business discovery for /explore/:domain (Google Places if configured, else free OpenStreetMap)."""
    from app.integrations.google_places import (
        is_google_places_configured,
        search_google_places,
        search_openstreetmap_businesses,
    )
    from app.integrations.groq_ai import score_lead_with_ai

    q = payload.query.strip()
    if not q:
        raise HTTPException(status_code=400, detail="Search query is required.")

    if is_google_places_configured():
        res = search_google_places(
            query=q,
            location=payload.location,
            max_results=min(payload.max_results, 10),
            enrich_websites=False,
        )
    else:
        res = search_openstreetmap_businesses(
            query=q,
            location=payload.location,
            max_results=min(payload.max_results, 10),
            enrich_websites=False,
        )

    scored_leads = []
    for item in res.get("leads", []):
        sc = score_lead_with_ai(item)
        dom = extract_domain(item.get("website", "")) if item.get("website") else ""
        favicon = f"https://www.google.com/s2/favicons?domain={dom}&sz=64" if dom else ""
        scored_leads.append({**item, "domain": dom, "favicon": favicon, "score": sc["score"], "score_reasons": sc["reasons"]})

    scored_leads.sort(key=lambda x: x["score"], reverse=True)
    return {
        "provider": res.get("provider", "openstreetmap"),
        "leads": scored_leads,
        "message": res.get("message", ""),
    }


@router.post("/analyze-website")
def analyze_website(
    payload: WebsiteAnalyzeRequest,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    start = time.time()
    url = normalize_url(payload.url)
    if not url or "." not in url:
        raise HTTPException(status_code=400, detail="Please enter a valid website URL (e.g., stripe.com).")

    cost = 0
    if current_user:
        cost = get_credit_cost(db, "credit_cost_website_analysis")
        deduct_credits(db, current_user, cost, f"Website analysis: {url}")

    scraped = scrape_website(url)
    ai_result = analyze_website_with_ai(url, scraped)

    record = WebsiteAnalysis(
        user_id=current_user.id if current_user else None,
        url=url,
        company_name=ai_result.get("company_name", ""),
        summary=ai_result.get("summary", ""),
        products_services=ai_result.get("products_services", []),
        target_market=ai_result.get("target_market", {}),
        competitors=ai_result.get("competitors", []),
        positioning=ai_result.get("positioning", ""),
        value_proposition=ai_result.get("value_proposition", ""),
        keywords=ai_result.get("keywords", []),
        raw_metadata={
            "reachable": scraped.get("reachable"),
            "status_code": scraped.get("status_code"),
            "title": scraped.get("title"),
            "emails_found": scraped.get("emails", []),
            "social_links": scraped.get("social_links", []),
            "error": scraped.get("error", ""),
        },
        ai_provider=ai_result.get("ai_provider", "html_extractor"),
        status="completed",
    )
    db.add(record)
    log_api_usage(
        db,
        user_id=current_user.id if current_user else None,
        provider=record.ai_provider,
        endpoint="/api/ai/analyze-website",
        credits_used=cost,
        status_code=200,
        start_time=start,
    )
    db.commit()
    db.refresh(record)

    return {
        "id": record.id,
        "url": record.url,
        "company_name": record.company_name,
        "summary": record.summary,
        "products_services": record.products_services,
        "target_market": record.target_market,
        "competitors": record.competitors,
        "positioning": record.positioning,
        "value_proposition": record.value_proposition,
        "keywords": record.keywords,
        "raw_metadata": record.raw_metadata,
        "ai_provider": record.ai_provider,
        "groq_configured": is_groq_configured(),
        "created_at": record.created_at.isoformat(),
    }


@router.get("/analyses")
def list_analyses(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(WebsiteAnalysis)
        .filter(WebsiteAnalysis.user_id == current_user.id)
        .order_by(WebsiteAnalysis.created_at.desc())
        .limit(30)
        .all()
    )
    return [
        {
            "id": r.id,
            "url": r.url,
            "company_name": r.company_name,
            "summary": r.summary,
            "products_services": r.products_services,
            "target_market": r.target_market,
            "competitors": r.competitors,
            "positioning": r.positioning,
            "value_proposition": r.value_proposition,
            "keywords": r.keywords,
            "raw_metadata": r.raw_metadata,
            "ai_provider": r.ai_provider,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/generate-icp")
def generate_icp(
    payload: GenerateICPRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    start = time.time()
    cost = get_credit_cost(db, "credit_cost_icp_research")
    deduct_credits(db, current_user, cost, "AI Customer Research (ICP Generation)")

    analysis = None
    summary = payload.business_description.strip()
    products: List[str] = []

    if payload.analysis_id:
        analysis = (
            db.query(WebsiteAnalysis)
            .filter(WebsiteAnalysis.id == payload.analysis_id, WebsiteAnalysis.user_id == current_user.id)
            .first()
        )
        if analysis:
            summary = summary or analysis.summary
            products = analysis.products_services or []

    if not summary:
        summary = f"{current_user.company_name or 'B2B Company'} ({current_user.website_url or 'website'})"

    icp_data = generate_icp_with_ai(
        business_summary=summary,
        products_services=products,
        target_hint=payload.ideal_customer_hint,
        geography_hint=payload.geography,
    )

    icp = ICPProfile(
        user_id=current_user.id,
        analysis_id=analysis.id if analysis else None,
        title=icp_data.get("title", "Ideal Customer Profile"),
        industries=icp_data.get("industries", []),
        business_categories=icp_data.get("business_categories", []),
        locations=icp_data.get("locations", []),
        company_sizes=icp_data.get("company_sizes", []),
        decision_makers=icp_data.get("decision_makers", []),
        pain_points=icp_data.get("pain_points", []),
        buying_signals=icp_data.get("buying_signals", []),
        keywords=icp_data.get("keywords", []),
        messaging_angles=icp_data.get("messaging_angles", []),
    )
    db.add(icp)
    log_api_usage(
        db,
        user_id=current_user.id,
        provider=icp_data.get("ai_provider", "groq"),
        endpoint="/api/ai/generate-icp",
        credits_used=cost,
        status_code=200,
        start_time=start,
    )
    db.commit()
    db.refresh(icp)
    return _serialize_icp(icp)


@router.get("/icps")
def list_icps(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(ICPProfile)
        .filter(ICPProfile.user_id == current_user.id)
        .order_by(ICPProfile.created_at.desc())
        .all()
    )
    return [_serialize_icp(r) for r in rows]


@router.delete("/icps/{icp_id}")
def delete_icp(icp_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    icp = db.query(ICPProfile).filter(ICPProfile.id == icp_id, ICPProfile.user_id == current_user.id).first()
    if not icp:
        raise HTTPException(status_code=404, detail="ICP not found")
    db.delete(icp)
    db.commit()
    return {"deleted": True}


@router.post("/personalize/{lead_id}")
def personalize_for_lead(
    lead_id: int,
    payload: PersonalizeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    start = time.time()
    lead = db.query(Lead).filter(Lead.id == lead_id, Lead.user_id == current_user.id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")

    cost = get_credit_cost(db, "credit_cost_personalization")
    deduct_credits(db, current_user, cost, f"AI personalization for {lead.business_name}")

    lead_dict = {
        "business_name": lead.business_name,
        "website": lead.website,
        "location": lead.location,
        "industry": lead.industry,
        "business_category": lead.business_category,
        "decision_maker_name": lead.decision_maker_name,
        "decision_maker_role": lead.decision_maker_role,
        "company_info": lead.company_info,
    }
    res = personalize_outreach_with_ai(
        lead=lead_dict,
        sender_company=current_user.company_name or current_user.full_name,
        sender_offer=payload.sender_offer or "B2B growth and lead automation",
        booking_url=current_user.calendar_booking_url or "",
    )
    log_api_usage(
        db,
        user_id=current_user.id,
        provider=res.get("ai_provider", "groq"),
        endpoint=f"/api/ai/personalize/{lead_id}",
        credits_used=cost,
        status_code=200,
        start_time=start,
    )
    db.commit()
    return res


@router.post("/assistant")
def assistant_chat(
    payload: AssistantRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    start = time.time()
    cost = get_credit_cost(db, "credit_cost_ai_assistant")
    deduct_credits(db, current_user, cost, "AI Sales Assistant message")

    lead_count = db.query(Lead).filter(Lead.user_id == current_user.id).count()
    ctx = (
        f"User: {current_user.full_name}, Company: {current_user.company_name or 'N/A'}, "
        f"Website: {current_user.website_url or 'N/A'}, Total Leads in CRM: {lead_count}, "
        f"Credits Remaining: {current_user.credits_balance}"
    )
    res = ai_assistant_chat([m.model_dump() for m in payload.messages], user_context=ctx)
    log_api_usage(
        db,
        user_id=current_user.id,
        provider=res.get("ai_provider", "groq"),
        endpoint="/api/ai/assistant",
        credits_used=cost,
        status_code=200,
        start_time=start,
    )
    db.commit()
    return res


def _serialize_icp(icp: ICPProfile) -> Dict[str, Any]:
    return {
        "id": icp.id,
        "analysis_id": icp.analysis_id,
        "title": icp.title,
        "industries": icp.industries or [],
        "business_categories": icp.business_categories or [],
        "locations": icp.locations or [],
        "company_sizes": icp.company_sizes or [],
        "decision_makers": icp.decision_makers or [],
        "pain_points": icp.pain_points or [],
        "buying_signals": icp.buying_signals or [],
        "keywords": icp.keywords or [],
        "messaging_angles": icp.messaging_angles or [],
        "created_at": icp.created_at.isoformat(),
    }
