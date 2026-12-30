import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.credits import deduct_credits, get_credit_cost, log_api_usage
from app.database import get_db
from app.integrations.email_provider import get_email_provider_status, send_outbound_email
from app.integrations.groq_ai import personalize_outreach_with_ai, suggest_reply_with_ai
from app.integrations.whatsapp_provider import is_whatsapp_configured, send_whatsapp_message
from app.models import Campaign, CampaignLead, Lead, OutreachMessage, User

router = APIRouter(tags=["Campaigns & Outreach"])


class CampaignCreateRequest(BaseModel):
    name: str
    channel: str = "email"  # email | whatsapp | multi
    icp_id: Optional[int] = None
    subject_template: str = ""
    body_template: str = ""
    whatsapp_template: str = ""
    follow_up_days: List[int] = [3, 7, 14]
    daily_limit: int = 50


class CampaignUpdateRequest(BaseModel):
    name: Optional[str] = None
    status: Optional[str] = None
    subject_template: Optional[str] = None
    body_template: Optional[str] = None
    whatsapp_template: Optional[str] = None
    follow_up_days: Optional[List[int]] = None
    daily_limit: Optional[int] = None


class AddLeadsRequest(BaseModel):
    lead_ids: List[int]
    auto_personalize: bool = True
    sender_offer: str = ""


class RecordReplyRequest(BaseModel):
    reply_text: str


class BookMeetingRequest(BaseModel):
    meeting_time: datetime


class DirectEmailRequest(BaseModel):
    lead_id: int
    subject: str
    body: str
    campaign_id: Optional[int] = None


class DirectWhatsAppRequest(BaseModel):
    lead_id: int
    body: str
    campaign_id: Optional[int] = None


def serialize_campaign(c: Campaign) -> Dict[str, Any]:
    return {
        "id": c.id,
        "name": c.name,
        "channel": c.channel,
        "status": c.status,
        "icp_id": c.icp_id,
        "subject_template": c.subject_template,
        "body_template": c.body_template,
        "whatsapp_template": c.whatsapp_template,
        "follow_up_days": c.follow_up_days or [3, 7, 14],
        "daily_limit": c.daily_limit,
        "total_leads": c.total_leads,
        "sent_count": c.sent_count,
        "opened_count": c.opened_count,
        "replied_count": c.replied_count,
        "meetings_booked": c.meetings_booked,
        "created_at": c.created_at.isoformat(),
    }


@router.get("/api/campaigns")
def list_campaigns(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(Campaign)
        .filter(Campaign.user_id == current_user.id)
        .order_by(Campaign.created_at.desc())
        .all()
    )
    return [serialize_campaign(c) for c in rows]


@router.post("/api/campaigns", status_code=201)
def create_campaign(
    payload: CampaignCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = Campaign(
        user_id=current_user.id,
        icp_id=payload.icp_id,
        name=payload.name.strip(),
        channel=payload.channel,
        status="draft",
        subject_template=payload.subject_template,
        body_template=payload.body_template,
        whatsapp_template=payload.whatsapp_template,
        follow_up_days=payload.follow_up_days,
        daily_limit=payload.daily_limit,
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    return serialize_campaign(c)


@router.get("/api/campaigns/{campaign_id}")
def get_campaign(campaign_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.query(Campaign).filter(Campaign.id == campaign_id, Campaign.user_id == current_user.id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Campaign not found")
    data = serialize_campaign(c)
    links = db.query(CampaignLead).filter(CampaignLead.campaign_id == c.id).all()
    data["leads"] = [
        {
            "campaign_lead_id": cl.id,
            "lead_id": cl.lead_id,
            "business_name": cl.lead.business_name if cl.lead else "",
            "email": cl.lead.email if cl.lead else "",
            "phone": cl.lead.whatsapp_number or (cl.lead.phone if cl.lead else ""),
            "score": cl.lead.score if cl.lead else 0,
            "status": cl.status,
            "personalized_subject": cl.personalized_subject,
            "personalized_email": cl.personalized_email,
            "personalized_whatsapp": cl.personalized_whatsapp,
            "personalized_followup": cl.personalized_followup,
            "calling_script": cl.calling_script,
            "last_sent_at": cl.last_sent_at.isoformat() if cl.last_sent_at else None,
            "next_follow_up_at": cl.next_follow_up_at.isoformat() if cl.next_follow_up_at else None,
            "reply_text": cl.reply_text,
            "ai_reply_suggestion": cl.ai_reply_suggestion,
            "meeting_time": cl.meeting_time.isoformat() if cl.meeting_time else None,
        }
        for cl in links
    ]
    return data


@router.patch("/api/campaigns/{campaign_id}")
def update_campaign(
    campaign_id: int,
    payload: CampaignUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = db.query(Campaign).filter(Campaign.id == campaign_id, Campaign.user_id == current_user.id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Campaign not found")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(c, field, val)
    db.commit()
    db.refresh(c)
    return serialize_campaign(c)


@router.delete("/api/campaigns/{campaign_id}")
def delete_campaign(campaign_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.query(Campaign).filter(Campaign.id == campaign_id, Campaign.user_id == current_user.id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Campaign not found")
    db.delete(c)
    db.commit()
    return {"deleted": True}


@router.post("/api/campaigns/{campaign_id}/add-leads")
def add_leads_to_campaign(
    campaign_id: int,
    payload: AddLeadsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = db.query(Campaign).filter(Campaign.id == campaign_id, Campaign.user_id == current_user.id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Campaign not found")

    leads = db.query(Lead).filter(Lead.user_id == current_user.id, Lead.id.in_(payload.lead_ids)).all()
    added = 0
    for l in leads:
        exists = (
            db.query(CampaignLead)
            .filter(CampaignLead.campaign_id == c.id, CampaignLead.lead_id == l.id)
            .first()
        )
        if exists:
            continue

        subj = c.subject_template
        email_body = c.body_template
        wa_body = c.whatsapp_template
        followup = ""
        script = ""

        if payload.auto_personalize:
            pers = personalize_outreach_with_ai(
                lead={
                    "business_name": l.business_name,
                    "website": l.website,
                    "location": l.location,
                    "industry": l.industry,
                    "decision_maker_name": l.decision_maker_name,
                    "company_info": l.company_info,
                },
                sender_company=current_user.company_name or current_user.full_name,
                sender_offer=payload.sender_offer or "B2B lead generation and outreach automation",
                booking_url=current_user.calendar_booking_url or "",
            )
            subj = subj or pers.get("subject_line", "")
            email_body = email_body or pers.get("cold_email", "")
            wa_body = wa_body or pers.get("whatsapp_message", "")
            followup = pers.get("follow_up_email", "")
            script = pers.get("calling_script", "")

        db.add(
            CampaignLead(
                campaign_id=c.id,
                lead_id=l.id,
                status="pending",
                personalized_subject=subj,
                personalized_email=email_body,
                personalized_whatsapp=wa_body,
                personalized_followup=followup,
                calling_script=script,
            )
        )
        added += 1

    c.total_leads = db.query(CampaignLead).filter(CampaignLead.campaign_id == c.id).count() + added
    db.commit()
    return {"added": added, "total_leads": c.total_leads}


@router.post("/api/campaigns/{campaign_id}/launch")
def launch_campaign(
    campaign_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = db.query(Campaign).filter(Campaign.id == campaign_id, Campaign.user_id == current_user.id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Campaign not found")

    email_status = get_email_provider_status()
    wa_configured = is_whatsapp_configured()

    if c.channel == "email" and not email_status["configured"]:
        return {
            "launched": False,
            "configured": False,
            "missing_env_vars": ["RESEND_API_KEY or SENDGRID_API_KEY"],
            "message": "Email provider is not configured. Add RESEND_API_KEY or SENDGRID_API_KEY in .env to send live emails.",
        }
    if c.channel == "whatsapp" and not wa_configured:
        return {
            "launched": False,
            "configured": False,
            "missing_env_vars": ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
            "message": "Meta WhatsApp Cloud API is not configured. Add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in .env.",
        }

    c.status = "active"
    pending = (
        db.query(CampaignLead)
        .filter(CampaignLead.campaign_id == c.id, CampaignLead.status == "pending")
        .limit(c.daily_limit or 50)
        .all()
    )

    sent = 0
    failed = 0
    for link in pending:
        lead = link.lead
        if not lead:
            continue
        if c.channel in ("email", "multi") and lead.email:
            cost = get_credit_cost(db, "credit_cost_email_send")
            deduct_credits(db, current_user, cost, f"Campaign email to {lead.email}")
            res = send_outbound_email(
                to_email=lead.email,
                subject=link.personalized_subject or c.subject_template or f"Quick idea for {lead.business_name}",
                body=link.personalized_email or c.body_template or "",
            )
            db.add(
                OutreachMessage(
                    user_id=current_user.id,
                    campaign_id=c.id,
                    lead_id=lead.id,
                    channel="email",
                    direction="outbound",
                    subject=link.personalized_subject or c.subject_template,
                    body=link.personalized_email or c.body_template,
                    provider=res.get("provider", "none"),
                    provider_message_id=res.get("message_id", ""),
                    status="sent" if res.get("success") else "failed",
                    error_message=res.get("error", ""),
                )
            )
            if res.get("success"):
                link.status = "sent"
                link.last_sent_at = datetime.now(timezone.utc)
                days = (c.follow_up_days or [3])[0]
                link.next_follow_up_at = datetime.now(timezone.utc) + timedelta(days=days)
                lead.status = "contacted"
                sent += 1
            else:
                failed += 1
        elif c.channel == "whatsapp" and (lead.whatsapp_number or lead.phone):
            cost = get_credit_cost(db, "credit_cost_whatsapp_send")
            deduct_credits(db, current_user, cost, f"Campaign WhatsApp to {lead.business_name}")
            res = send_whatsapp_message(
                to_phone=lead.whatsapp_number or lead.phone,
                body=link.personalized_whatsapp or c.whatsapp_template or "",
            )
            db.add(
                OutreachMessage(
                    user_id=current_user.id,
                    campaign_id=c.id,
                    lead_id=lead.id,
                    channel="whatsapp",
                    direction="outbound",
                    body=link.personalized_whatsapp or c.whatsapp_template,
                    provider="meta_whatsapp_cloud",
                    provider_message_id=res.get("message_id", ""),
                    status="sent" if res.get("success") else "failed",
                    error_message=res.get("error", ""),
                )
            )
            if res.get("success"):
                link.status = "sent"
                link.last_sent_at = datetime.now(timezone.utc)
                lead.status = "contacted"
                sent += 1
            else:
                failed += 1

    c.sent_count = (c.sent_count or 0) + sent
    db.commit()
    return {"launched": True, "configured": True, "sent": sent, "failed": failed, "campaign": serialize_campaign(c)}


@router.post("/api/campaigns/{campaign_id}/leads/{campaign_lead_id}/record-reply")
def record_reply(
    campaign_id: int,
    campaign_lead_id: int,
    payload: RecordReplyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = db.query(Campaign).filter(Campaign.id == campaign_id, Campaign.user_id == current_user.id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Campaign not found")
    cl = db.query(CampaignLead).filter(CampaignLead.id == campaign_lead_id, CampaignLead.campaign_id == c.id).first()
    if not cl:
        raise HTTPException(status_code=404, detail="Campaign lead not found")

    cl.reply_text = payload.reply_text.strip()
    cl.status = "replied"
    if cl.lead:
        cl.lead.status = "replied"

    ai_sug = suggest_reply_with_ai(
        lead={"business_name": cl.lead.business_name if cl.lead else ""},
        incoming_reply=cl.reply_text,
        booking_url=current_user.calendar_booking_url or "",
    )
    cl.ai_reply_suggestion = ai_sug.get("suggested_reply", "")
    c.replied_count = (c.replied_count or 0) + 1

    db.add(
        OutreachMessage(
            user_id=current_user.id,
            campaign_id=c.id,
            lead_id=cl.lead_id,
            channel=c.channel if c.channel != "multi" else "email",
            direction="inbound",
            body=cl.reply_text,
            provider="inbound_reply",
            status="replied",
        )
    )
    db.commit()
    return {
        "intent": ai_sug.get("intent", "interested"),
        "ai_reply_suggestion": cl.ai_reply_suggestion,
    }


@router.post("/api/campaigns/{campaign_id}/leads/{campaign_lead_id}/book-meeting")
def book_meeting(
    campaign_id: int,
    campaign_lead_id: int,
    payload: BookMeetingRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = db.query(Campaign).filter(Campaign.id == campaign_id, Campaign.user_id == current_user.id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Campaign not found")
    cl = db.query(CampaignLead).filter(CampaignLead.id == campaign_lead_id, CampaignLead.campaign_id == c.id).first()
    if not cl:
        raise HTTPException(status_code=404, detail="Campaign lead not found")

    cl.meeting_time = payload.meeting_time
    cl.status = "booked"
    if cl.lead:
        cl.lead.status = "meeting_booked"
    c.meetings_booked = (c.meetings_booked or 0) + 1
    db.commit()
    return {"booked": True, "meeting_time": cl.meeting_time.isoformat()}


@router.post("/api/outreach/send-email")
def send_direct_email(
    payload: DirectEmailRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    start = time.time()
    lead = db.query(Lead).filter(Lead.id == payload.lead_id, Lead.user_id == current_user.id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    if not lead.email:
        raise HTTPException(status_code=400, detail="Lead does not have an email address.")

    res = send_outbound_email(to_email=lead.email, subject=payload.subject, body=payload.body)
    if res.get("success"):
        cost = get_credit_cost(db, "credit_cost_email_send")
        deduct_credits(db, current_user, cost, f"Direct email to {lead.email}")
        lead.status = "contacted"

    msg = OutreachMessage(
        user_id=current_user.id,
        campaign_id=payload.campaign_id,
        lead_id=lead.id,
        channel="email",
        direction="outbound",
        subject=payload.subject,
        body=payload.body,
        provider=res.get("provider", "none"),
        provider_message_id=res.get("message_id", ""),
        status="sent" if res.get("success") else "failed",
        error_message=res.get("error", ""),
    )
    db.add(msg)
    log_api_usage(
        db,
        user_id=current_user.id,
        provider=res.get("provider", "email"),
        endpoint="/api/outreach/send-email",
        credits_used=1 if res.get("success") else 0,
        status_code=200 if res.get("success") else 503,
        start_time=start,
        error_message=res.get("error", ""),
    )
    db.commit()
    return {**res, "message_db_id": msg.id}


@router.post("/api/outreach/send-whatsapp")
def send_direct_whatsapp(
    payload: DirectWhatsAppRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    start = time.time()
    lead = db.query(Lead).filter(Lead.id == payload.lead_id, Lead.user_id == current_user.id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    phone = lead.whatsapp_number or lead.phone
    if not phone:
        raise HTTPException(status_code=400, detail="Lead does not have a phone or WhatsApp number.")

    res = send_whatsapp_message(to_phone=phone, body=payload.body)
    if res.get("success"):
        cost = get_credit_cost(db, "credit_cost_whatsapp_send")
        deduct_credits(db, current_user, cost, f"Direct WhatsApp to {lead.business_name}")
        lead.status = "contacted"

    msg = OutreachMessage(
        user_id=current_user.id,
        campaign_id=payload.campaign_id,
        lead_id=lead.id,
        channel="whatsapp",
        direction="outbound",
        body=payload.body,
        provider="meta_whatsapp_cloud",
        provider_message_id=res.get("message_id", ""),
        status="sent" if res.get("success") else "failed",
        error_message=res.get("error", ""),
    )
    db.add(msg)
    log_api_usage(
        db,
        user_id=current_user.id,
        provider="meta_whatsapp_cloud",
        endpoint="/api/outreach/send-whatsapp",
        credits_used=2 if res.get("success") else 0,
        status_code=200 if res.get("success") else 503,
        start_time=start,
        error_message=res.get("error", ""),
    )
    db.commit()
    return {**res, "message_db_id": msg.id}


@router.get("/api/outreach/messages")
def list_outreach_messages(
    channel: str = "",
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(OutreachMessage).filter(OutreachMessage.user_id == current_user.id)
    if channel:
        q = q.filter(OutreachMessage.channel == channel)
    rows = q.order_by(OutreachMessage.created_at.desc()).limit(100).all()
    lead_map = {
        l.id: l.business_name
        for l in db.query(Lead).filter(Lead.user_id == current_user.id).all()
    }
    return [
        {
            "id": m.id,
            "campaign_id": m.campaign_id,
            "lead_id": m.lead_id,
            "lead_name": lead_map.get(m.lead_id, f"Lead #{m.lead_id}"),
            "channel": m.channel,
            "direction": m.direction,
            "subject": m.subject,
            "body": m.body,
            "provider": m.provider,
            "status": m.status,
            "error_message": m.error_message,
            "created_at": m.created_at.isoformat(),
        }
        for m in rows
    ]


@router.get("/api/analytics/overview")
def analytics_overview(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    leads = db.query(Lead).filter(Lead.user_id == current_user.id).all()
    campaigns = db.query(Campaign).filter(Campaign.user_id == current_user.id).all()
    messages = db.query(OutreachMessage).filter(OutreachMessage.user_id == current_user.id).all()

    total_leads = len(leads)
    avg_score = round(sum(l.score for l in leads) / total_leads, 1) if total_leads else 0
    hot_leads = sum(1 for l in leads if l.score >= 75)
    status_counts: Dict[str, int] = {}
    for l in leads:
        status_counts[l.status] = status_counts.get(l.status, 0) + 1

    total_sent = sum(c.sent_count or 0 for c in campaigns) + sum(
        1 for m in messages if m.campaign_id is None and m.direction == "outbound" and m.status == "sent"
    )
    total_replied = sum(c.replied_count or 0 for c in campaigns)
    total_meetings = sum(c.meetings_booked or 0 for c in campaigns)
    reply_rate = round((total_replied / total_sent) * 100, 1) if total_sent else 0.0

    return {
        "total_leads": total_leads,
        "hot_leads": hot_leads,
        "avg_lead_score": avg_score,
        "active_campaigns": sum(1 for c in campaigns if c.status == "active"),
        "total_campaigns": len(campaigns),
        "total_sent": total_sent,
        "total_replied": total_replied,
        "total_meetings": total_meetings,
        "reply_rate_pct": reply_rate,
        "credits_balance": current_user.credits_balance,
        "status_breakdown": [{"status": k, "count": v} for k, v in status_counts.items()],
        "campaign_performance": [
            {
                "name": c.name,
                "sent": c.sent_count or 0,
                "replied": c.replied_count or 0,
                "meetings": c.meetings_booked or 0,
                "status": c.status,
            }
            for c in campaigns[:8]
        ],
    }
