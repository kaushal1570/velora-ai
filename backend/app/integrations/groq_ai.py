import json
import re
from typing import Any, Dict, List, Optional

import httpx

from app.config import settings

GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"


def is_groq_configured() -> bool:
    return bool(settings.GROQ_API_KEY and settings.GROQ_API_KEY.strip())


def _call_groq(
    messages: List[Dict[str, str]],
    temperature: float = 0.3,
    json_mode: bool = False,
    max_tokens: int = 1800,
) -> Dict[str, Any]:
    if not is_groq_configured():
        return {"ok": False, "error": "GROQ_API_KEY is not configured in environment."}

    headers = {
        "Authorization": f"Bearer {settings.GROQ_API_KEY.strip()}",
        "Content-Type": "application/json",
    }
    FALLBACK_MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"]
    primary = (settings.GROQ_MODEL or FALLBACK_MODELS[0]).strip()
    candidates = [primary] + [m for m in FALLBACK_MODELS if m != primary]

    try:
        with httpx.Client(timeout=35.0) as client:
            last_err = ""
            for model_name in candidates:
                payload: Dict[str, Any] = {
                    "model": model_name,
                    "messages": messages,
                    "temperature": temperature,
                    "max_tokens": max_tokens,
                }
                if json_mode:
                    payload["response_format"] = {"type": "json_object"}
                resp = client.post(GROQ_API_URL, headers=headers, json=payload)
                if resp.status_code == 404:
                    last_err = f"Model {model_name} not found"
                    continue
                if resp.status_code != 200 and json_mode:
                    payload.pop("response_format", None)
                    resp = client.post(GROQ_API_URL, headers=headers, json=payload)
                if resp.status_code == 200:
                    data = resp.json()
                    content = data["choices"][0]["message"]["content"]
                    return {"ok": True, "content": content, "usage": data.get("usage", {})}
                last_err = f"Groq API error {resp.status_code}: {resp.text[:300]}"
                break
            return {"ok": False, "error": last_err or "Groq call failed"}
    except Exception as exc:
        return {"ok": False, "error": str(exc)[:300]}


def _safe_json_loads(text: str) -> Optional[Dict[str, Any]]:
    cleaned = (text or "").strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        return json.loads(cleaned)
    except Exception:
        m = re.search(r"\{.*\}", cleaned, re.S)
        if m:
            try:
                return json.loads(m.group(0))
            except Exception:
                return None
    return None


def analyze_website_with_ai(url: str, scraped: Dict[str, Any]) -> Dict[str, Any]:
    """Analyze a website's products, services, target market, competitors, and positioning."""
    domain = scraped.get("domain") or url
    company_name = scraped.get("og_site_name") or (scraped.get("title", "").split("|")[0].split("-")[0].strip()) or domain

    if is_groq_configured():
        prompt = f"""Analyze this business website carefully and return strictly valid JSON with keys:
- company_name (string)
- summary (2-3 sentence executive summary accurately describing what this exact business does and where it operates)
- highlights (array of 3 concise bullet strings summarizing key differentiators)
- products_services (array of 3-6 specific products or services offered on the site)
- target_market (object with keys: primary_segments (array), geography (string - exact city/region/country mentioned on site), company_size (string), buyer_personas (array))
- competitor_search_queries (array of 3 short search phrases used to find direct competitors, e.g. ["girls PG Karol Bagh", "women's hostel Karol Bagh", "UPSC girls accommodation"])
- competitors (array of 6-9 real competitor website domains in the SAME niche and geography, e.g. ["stanzaliving.com", "your-space.in", "zolo.in"] — domain format only, no https://)
- positioning (string describing market positioning, e.g. "Girls' PG accommodation, Delhi")
- value_proposition (string describing core value prop)
- keywords (array of 6-10 specific search keywords relevant to their exact business & local partners)

Website URL: {url}
Title: {scraped.get('title', '')}
Meta Description: {scraped.get('meta_description', '')}
Headings: {json.dumps(scraped.get('headings', []))}
Text Excerpt: {scraped.get('text_excerpt', '')[:2500]}
"""
        res = _call_groq(
            [
                {"role": "system", "content": "You are a senior B2B growth strategist and market researcher. Output valid JSON only. Always include 6-9 real competitor domains in the exact same niche and geography."},
                {"role": "user", "content": prompt},
            ],
            json_mode=True,
        )
        if res["ok"]:
            parsed = _safe_json_loads(res["content"])
            if parsed:
                parsed["ai_provider"] = "groq"
                parsed["groq_configured"] = True
                return parsed

    # Deterministic context-aware extraction from real scraped HTML when GROQ_API_KEY is not configured
    headings = scraped.get("headings") or []
    meta_desc = scraped.get("meta_description") or ""
    full_text = f"{scraped.get('title', '')} {meta_desc} {' '.join(headings[:6])} {scraped.get('text_excerpt', '')[:800]}"
    lower_text = full_text.lower()

    # Detect geography from text
    detected_geo = "Global"
    for loc_name in ["Delhi NCR", "Karol Bagh, Delhi", "New Delhi", "Delhi", "Noida", "Gurugram", "Bengaluru", "Mumbai", "Hyderabad", "Pune", "India", "London", "United Kingdom", "New York", "United States"]:
        if loc_name.lower() in lower_text:
            detected_geo = loc_name
            break

    words = re.findall(r"\b[a-zA-Z]{4,}\b", f"{scraped.get('title', '')} {meta_desc} {' '.join(headings[:6])}")
    stop = {"with", "that", "this", "from", "your", "their", "have", "will", "more", "about", "home", "page", "free", "best", "near", "around", "built", "away", "plus", "step"}
    keywords = []
    for w in words:
        lw = w.lower()
        if lw not in stop and lw not in keywords:
            keywords.append(lw)
        if len(keywords) >= 8:
            break

    summary = meta_desc or (
        f"Live website metadata extracted from {domain}."
        if scraped.get("reachable")
        else f"Website {domain} could not be fetched directly ({scraped.get('error', 'unreachable')}). Configure GROQ_API_KEY for deep AI analysis."
    )

    return {
        "company_name": company_name[:120],
        "summary": summary,
        "highlights": headings[:3] if headings else [summary[:90]],
        "products_services": headings[:5] if headings else [f"Core offering on {domain}"],
        "target_market": {
            "primary_segments": keywords[:3] or ["Local Partners", "Institutional Buyers"],
            "geography": detected_geo,
            "company_size": "10-250 employees",
            "buyer_personas": ["Founder / Director", "Operations Manager", "Partnerships Head"],
        },
        "competitor_search_queries": [f"{' '.join(keywords[:2])} {detected_geo}".strip(), f"alternatives to {company_name}", f"top {keywords[0] if keywords else 'providers'} {detected_geo}".strip()],
        "competitors": [],
        "positioning": f"{company_name}, {detected_geo}",
        "value_proposition": meta_desc or (headings[0] if headings else f"Solutions provided by {company_name}"),
        "keywords": keywords or [domain.split(".")[0]],
        "ai_provider": "html_extractor",
        "groq_configured": is_groq_configured(),
    }


def generate_icp_with_ai(
    business_summary: str,
    products_services: List[str],
    target_hint: str = "",
    geography_hint: str = "",
) -> Dict[str, Any]:
    if is_groq_configured():
        prompt = f"""Generate a highly specific B2B Ideal Customer Profile (ICP) and B2B referral/partner segments in strictly valid JSON with keys:
- title (string, concise ICP name)
- industries (array of 4-6 target industries or partner verticals)
- business_categories (array of 4-6 specific Google Places / directory search categories, e.g. for a Girls PG near UPSC coaching use "UPSC Coaching Institute", "Test Prep Center", "Education Consultant", "Training Institute"; for a school admission portal use "CBSE School", "Preschool", "Education Consultant", "Coaching Center")
- locations (array of 3-5 exact target cities or regions matching the business)
- company_sizes (array of 2-3 headcount bands e.g. "11-50", "51-200")
- decision_makers (array of 4-6 job titles)
- pain_points (array of 4-5 specific buyer pain points)
- buying_signals (array of 4-5 observable buying triggers)
- keywords (array of 6-8 search keywords)
- messaging_angles (array of 3-4 outbound value angles)

Business Summary: {business_summary}
Products/Services: {json.dumps(products_services)}
Target Hint: {target_hint}
Geography Hint: {geography_hint}
"""
        res = _call_groq(
            [
                {"role": "system", "content": "You are an expert B2B outbound strategist. Output valid JSON only. Tailor every category and location strictly to the business summary provided."},
                {"role": "user", "content": prompt},
            ],
            json_mode=True,
        )
        if res["ok"]:
            parsed = _safe_json_loads(res["content"])
            if parsed:
                parsed["ai_provider"] = "groq"
                return parsed

    # Context-aware fallback based on actual scraped business summary (never blindly returning Software Company)
    lower = f"{business_summary} {' '.join(products_services)} {target_hint}".lower()
    locs = [x.strip() for x in geography_hint.split(",") if x.strip()] if geography_hint and geography_hint.lower() != "global" else ["Delhi", "India"]

    if any(k in lower for k in ("pg", "hostel", "coliving", "co-living", "upsc", "aspirant", "accommodation", "girls")):
        return {
            "title": "Education & Coaching Partners (Student Housing)",
            "industries": ["UPSC & Exam Prep Coaching", "Test Prep Centers", "Educational Consultants", "Training Institutes"],
            "business_categories": ["Coaching Institute", "Test Prep Center", "Educational Consultant", "Training Institute", "College"],
            "locations": locs,
            "company_sizes": ["10-50 employees", "51-200 employees"],
            "decision_makers": ["Institute Director", "Student Welfare Head", "Center Manager", "Counseling Lead"],
            "pain_points": [
                "Outstation students struggle to find safe, verified accommodation near coaching centers",
                "Parents demand biometric security and nutritious meals before enrolling students",
            ],
            "buying_signals": [
                "New exam batch intakes starting soon",
                "High volume of outstation student enrollments",
            ],
            "keywords": ["upsc coaching", "ias institute", "test prep", "student counseling"],
            "messaging_angles": ["Preferred verified girls' PG partner within walking distance of classes"],
            "ai_provider": "context_extractor",
        }

    if any(k in lower for k in ("school", "nursery", "cbse", "admission", "preschool", "kindergarten")):
        return {
            "title": "Schools, Preschools & Admission Partners",
            "industries": ["K-12 Private Schools", "Preschools & Playgroups", "Education Consultants", "Parenting Communities"],
            "business_categories": ["CBSE School", "Preschool", "Playgroup", "Education Consultant", "Coaching Center"],
            "locations": locs,
            "company_sizes": ["20-100 employees", "100-500 employees"],
            "decision_makers": ["Admissions Head", "School Principal", "Marketing Director", "Trust Secretary"],
            "pain_points": [
                "High parent acquisition cost during nursery & K-12 admission season",
                "Low visibility among parents actively comparing schools in Delhi NCR",
            ],
            "buying_signals": [
                "Open admissions for upcoming academic session",
                "Launching new branch or campus facilities",
            ],
            "keywords": ["cbse school", "nursery admission", "preschool", "playgroup"],
            "messaging_angles": ["Connect directly with high-intent parents shortlisting schools"],
            "ai_provider": "context_extractor",
        }

    return {
        "title": f"Primary B2B ICP ({target_hint[:40] if target_hint else 'Core Buyers'})",
        "industries": ["Local B2B Partners", "Service Providers", "Regional Agencies", "Enterprise Buyers"],
        "business_categories": products_services[:4] if products_services else ["Business Services", "Consulting", "Agency"],
        "locations": locs,
        "company_sizes": ["11-50 employees", "51-200 employees"],
        "decision_makers": ["Founder / CEO", "Director", "Head of Partnerships", "Operations Manager"],
        "pain_points": [
            "Inconsistent lead pipeline and high acquisition cost",
            "Manual outreach consuming team bandwidth",
        ],
        "buying_signals": [
            "Expanding local operations or hiring",
            "Active marketing and customer acquisition",
        ],
        "keywords": products_services[:5] if products_services else ["b2b", "partners", "growth"],
        "messaging_angles": [
            "Drive predictable qualified leads with targeted outreach",
        ],
        "ai_provider": "context_extractor",
    }


def score_lead_with_ai(lead: Dict[str, Any], icp: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Score a lead from 0 to 100 with transparent reasons."""
    if is_groq_configured():
        prompt = f"""Score this B2B lead from 0 to 100 based on data completeness, reachability, and ICP fit.
Return strictly valid JSON with keys:
- score (integer 0-100)
- reasons (array of 3-5 concise bullet strings explaining the score)

Lead: {json.dumps(lead)}
ICP: {json.dumps(icp or {})}
"""
        res = _call_groq(
            [
                {"role": "system", "content": "You are a B2B lead qualification analyst. Output valid JSON only."},
                {"role": "user", "content": prompt},
            ],
            json_mode=True,
            max_tokens=500,
        )
        if res["ok"]:
            parsed = _safe_json_loads(res["content"])
            if parsed and isinstance(parsed.get("score"), (int, float)):
                return {
                    "score": max(0, min(100, int(parsed["score"]))),
                    "reasons": parsed.get("reasons", []),
                    "ai_provider": "groq",
                }

    # Deterministic real-data scoring rubric
    score = 20
    reasons: List[str] = []
    if lead.get("website"):
        score += 15
        reasons.append("Active business website available (+15)")
    else:
        reasons.append("Missing business website (0)")

    if lead.get("email"):
        score += 20
        reasons.append("Direct public email found (+20)")
        if lead.get("email_verified") == "verified":
            score += 10
            reasons.append("Email deliverability verified (+10)")
    else:
        reasons.append("No public email yet — enrichment recommended")

    if lead.get("phone") or lead.get("whatsapp_number"):
        score += 10
        reasons.append("Direct phone/WhatsApp number available (+10)")

    if lead.get("decision_maker_name") or lead.get("decision_maker_role"):
        score += 10
        reasons.append("Decision-maker identified (+10)")

    if icp:
        icp_industries = [i.lower() for i in (icp.get("industries") or [])]
        lead_ind = (lead.get("industry") or lead.get("business_category") or "").lower()
        if lead_ind and any(ind in lead_ind or lead_ind in ind for ind in icp_industries):
            score += 15
            reasons.append(f"Strong ICP industry match: {lead.get('industry') or lead.get('business_category')} (+15)")
        else:
            score += 5
            reasons.append("Partial ICP alignment (+5)")
    elif lead.get("company_info"):
        score += 10
        reasons.append("Company profile metadata available (+10)")

    return {"score": max(0, min(100, score)), "reasons": reasons, "ai_provider": "rubric_engine"}


def personalize_outreach_with_ai(
    lead: Dict[str, Any],
    sender_company: str,
    sender_offer: str,
    booking_url: str = "",
) -> Dict[str, Any]:
    """Generate personalized cold email, subject line, WhatsApp message, follow-up, and call script."""
    if is_groq_configured():
        prompt = f"""Write hyper-personalized B2B outbound assets for this lead. Return strictly valid JSON with keys:
- subject_line (string, under 60 chars, no spam words)
- cold_email (string, concise 90-130 words, personalized to the lead's business)
- whatsapp_message (string, friendly conversational 2-3 sentences)
- follow_up_email (string, short 50-80 word follow-up referencing the first email)
- calling_script (string, 30-second cold call opener + discovery question + close)

Lead: {json.dumps(lead)}
Sender Company: {sender_company}
Sender Offer: {sender_offer}
Booking Link: {booking_url or 'Available upon reply'}
"""
        res = _call_groq(
            [
                {"role": "system", "content": "You are a top-performing B2B outbound copywriter. Output valid JSON only."},
                {"role": "user", "content": prompt},
            ],
            json_mode=True,
        )
        if res["ok"]:
            parsed = _safe_json_loads(res["content"])
            if parsed:
                parsed["ai_provider"] = "groq"
                return parsed

    name = lead.get("decision_maker_name") or "there"
    biz = lead.get("business_name") or "your team"
    loc = lead.get("location") or "your market"
    industry = lead.get("industry") or lead.get("business_category") or "your industry"
    cta = f"Grab a quick 15-min slot here: {booking_url}" if booking_url else "Open to a quick 10-minute chat this week?"

    return {
        "subject_line": f"Quick idea for {biz}",
        "cold_email": (
            f"Hi {name},\n\n"
            f"I came across {biz} in {loc} and noticed your work in {industry}. "
            f"At {sender_company or 'our team'}, we help similar teams with {sender_offer or 'predictable B2B lead generation and automated outreach'}.\n\n"
            f"We recently helped comparable companies book qualified demos without adding extra SDR overhead.\n\n"
            f"{cta}\n\n"
            f"Best,\n{sender_company or 'Team'}"
        ),
        "whatsapp_message": (
            f"Hi {name}, noticed {biz}'s work in {industry}. We help teams in {loc} streamline {sender_offer or 'client acquisition'}. "
            f"Would you be open to a quick 2-minute overview?"
        ),
        "follow_up_email": (
            f"Hi {name},\n\n"
            f"Just floating my previous note to the top of your inbox — would love to share a quick tailored breakdown for {biz}. "
            f"{cta}\n\nBest,\n{sender_company or 'Team'}"
        ),
        "calling_script": (
            f"Opener: Hi {name}, this is [Your Name] from {sender_company or 'our team'}. I know I'm catching you out of the blue — do you have 27 seconds?\n"
            f"Hook: I was looking at {biz} in {loc} and saw you're active in {industry}. We help teams like yours with {sender_offer or 'generating qualified B2B leads'}.\n"
            f"Discovery: How are you currently handling outbound prospect research and follow-ups?\n"
            f"Close: Let's book 15 minutes this Thursday to walk through a live sample for {biz}."
        ),
        "ai_provider": "template_engine",
    }


def suggest_reply_with_ai(lead: Dict[str, Any], incoming_reply: str, booking_url: str = "") -> Dict[str, Any]:
    if is_groq_configured():
        prompt = f"""A prospect replied to our outbound message. Classify intent (interested | objection | not_now | unsubscribe | question) and draft a crisp reply that moves toward booking a meeting.
Return JSON with keys: intent (string), suggested_reply (string).

Lead: {json.dumps(lead)}
Incoming Reply: {incoming_reply}
Calendar Link: {booking_url or 'Propose two time slots'}
"""
        res = _call_groq(
            [
                {"role": "system", "content": "You are a B2B sales development expert. Output valid JSON only."},
                {"role": "user", "content": prompt},
            ],
            json_mode=True,
            max_tokens=500,
        )
        if res["ok"]:
            parsed = _safe_json_loads(res["content"])
            if parsed:
                parsed["ai_provider"] = "groq"
                return parsed

    lower = incoming_reply.lower()
    if any(k in lower for k in ("unsubscribe", "remove", "stop", "not interested")):
        return {
            "intent": "unsubscribe",
            "suggested_reply": "Understood — I've removed you from our list immediately. Apologies for the interruption and wishing you all the best.",
            "ai_provider": "heuristic",
        }
    if any(k in lower for k in ("price", "cost", "how much", "details", "info")):
        return {
            "intent": "question",
            "suggested_reply": f"Thanks for getting back! Happy to share exact numbers tailored to {lead.get('business_name', 'your team')}. "
            + (f"You can pick a 15-min slot here: {booking_url}" if booking_url else "Does Tuesday or Thursday afternoon work for a quick 10-minute walkthrough?"),
            "ai_provider": "heuristic",
        }
    return {
        "intent": "interested",
        "suggested_reply": f"Awesome — glad this resonated! "
        + (f"Here is my calendar link to pick a convenient time: {booking_url}" if booking_url else "Would tomorrow at 2:00 PM or Thursday at 11:00 AM work for a quick 15-minute call?"),
        "ai_provider": "heuristic",
    }


def ai_assistant_chat(messages: List[Dict[str, str]], user_context: str = "") -> Dict[str, Any]:
    if is_groq_configured():
        sys_msg = {
            "role": "system",
            "content": (
                "You are Velora AI Assistant, a senior B2B sales strategist and lead generation copilot. "
                "Give actionable, concise advice on ICP targeting, cold email copywriting, WhatsApp outreach, "
                "objection handling, and CRM pipeline management.\n"
                f"Workspace Context: {user_context}"
            ),
        }
        res = _call_groq([sys_msg] + messages[-10:], temperature=0.5, max_tokens=1000)
        if res["ok"]:
            return {"reply": res["content"], "ai_provider": "groq", "groq_configured": True}

    last_user = messages[-1]["content"] if messages else ""
    return {
        "reply": (
            f"I received your question: \"{last_user[:180]}\".\n\n"
            "Note: `GROQ_API_KEY` is not configured in the server environment yet, so live LLM generation is running in local guidance mode. "
            "Add your `GROQ_API_KEY` in `.env` to unlock full Llama 3.3 70B sales copywriting, deep website analysis, and conversational coaching.\n\n"
            "In the meantime, you can use **Website Analysis**, **Find Leads**, **CRM**, and **Campaigns** directly from the sidebar."
        ),
        "ai_provider": "local_guidance",
        "groq_configured": False,
    }
