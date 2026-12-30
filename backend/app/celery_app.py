from celery import Celery
from app.config import settings

celery_app = Celery(
    "velora_worker",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
)


@celery_app.task(name="velora.process_campaign_batch")
def process_campaign_batch(campaign_id: int):
    """Background Celery task to process scheduled campaign sends and follow-ups."""
    from app.database import SessionLocal
    from app.models import Campaign, CampaignLead, Lead, OutreachMessage
    from app.integrations.email_provider import send_outbound_email
    from app.integrations.whatsapp_provider import send_whatsapp_message
    from datetime import datetime, timedelta, timezone

    db = SessionLocal()
    try:
        campaign = db.query(Campaign).filter(Campaign.id == campaign_id).first()
        if not campaign or campaign.status != "active":
            return {"status": "skipped", "reason": "campaign not active"}

        pending_links = (
            db.query(CampaignLead)
            .filter(CampaignLead.campaign_id == campaign_id, CampaignLead.status == "pending")
            .limit(campaign.daily_limit or 50)
            .all()
        )
        sent = 0
        for link in pending_links:
            lead = db.query(Lead).filter(Lead.id == link.lead_id).first()
            if not lead:
                continue

            if campaign.channel in ("email", "multi") and lead.email:
                subject = link.personalized_subject or campaign.subject_template or f"Quick idea for {lead.business_name}"
                body = link.personalized_email or campaign.body_template or ""
                res = send_outbound_email(to_email=lead.email, subject=subject, body=body)
                msg = OutreachMessage(
                    user_id=campaign.user_id,
                    campaign_id=campaign.id,
                    lead_id=lead.id,
                    channel="email",
                    direction="outbound",
                    subject=subject,
                    body=body,
                    provider=res.get("provider", "none"),
                    provider_message_id=res.get("message_id", ""),
                    status="sent" if res.get("success") else "failed",
                    error_message=res.get("error", ""),
                )
                db.add(msg)
                if res.get("success"):
                    link.status = "sent"
                    link.last_sent_at = datetime.now(timezone.utc)
                    days = (campaign.follow_up_days or [3])[0]
                    link.next_follow_up_at = datetime.now(timezone.utc) + timedelta(days=days)
                    lead.status = "contacted"
                    sent += 1

            elif campaign.channel == "whatsapp" and (lead.whatsapp_number or lead.phone):
                body = link.personalized_whatsapp or campaign.whatsapp_template or ""
                res = send_whatsapp_message(to_phone=lead.whatsapp_number or lead.phone, body=body)
                msg = OutreachMessage(
                    user_id=campaign.user_id,
                    campaign_id=campaign.id,
                    lead_id=lead.id,
                    channel="whatsapp",
                    direction="outbound",
                    body=body,
                    provider="meta_whatsapp_cloud",
                    provider_message_id=res.get("message_id", ""),
                    status="sent" if res.get("success") else "failed",
                    error_message=res.get("error", ""),
                )
                db.add(msg)
                if res.get("success"):
                    link.status = "sent"
                    link.last_sent_at = datetime.now(timezone.utc)
                    lead.status = "contacted"
                    sent += 1

        campaign.sent_count = (campaign.sent_count or 0) + sent
        db.commit()
        return {"status": "completed", "sent": sent}
    finally:
        db.close()
