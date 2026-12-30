from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=False)
    company_name = Column(String(255), default="")
    website_url = Column(String(500), default="")
    role = Column(String(32), default="user", nullable=False)  # user | admin
    is_active = Column(Boolean, default=True, nullable=False)
    plan_tier = Column(String(64), default="free_trial", nullable=False)
    credits_balance = Column(Integer, default=30, nullable=False)
    calendar_booking_url = Column(String(500), default="")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    analyses = relationship("WebsiteAnalysis", back_populates="user", cascade="all, delete-orphan")
    icp_profiles = relationship("ICPProfile", back_populates="user", cascade="all, delete-orphan")
    leads = relationship("Lead", back_populates="user", cascade="all, delete-orphan")
    campaigns = relationship("Campaign", back_populates="user", cascade="all, delete-orphan")
    transactions = relationship("CreditTransaction", back_populates="user", cascade="all, delete-orphan")


class WebsiteAnalysis(Base):
    __tablename__ = "website_analyses"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    url = Column(String(500), nullable=False)
    company_name = Column(String(255), default="")
    summary = Column(Text, default="")
    products_services = Column(JSON, default=list)
    target_market = Column(JSON, default=dict)
    competitors = Column(JSON, default=list)
    positioning = Column(Text, default="")
    value_proposition = Column(Text, default="")
    keywords = Column(JSON, default=list)
    raw_metadata = Column(JSON, default=dict)
    ai_provider = Column(String(64), default="groq")
    status = Column(String(32), default="completed")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="analyses")
    icp_profiles = relationship("ICPProfile", back_populates="analysis")


class ICPProfile(Base):
    __tablename__ = "icp_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    analysis_id = Column(Integer, ForeignKey("website_analyses.id", ondelete="SET NULL"), nullable=True)
    title = Column(String(255), nullable=False)
    industries = Column(JSON, default=list)
    business_categories = Column(JSON, default=list)
    locations = Column(JSON, default=list)
    company_sizes = Column(JSON, default=list)
    decision_makers = Column(JSON, default=list)
    pain_points = Column(JSON, default=list)
    buying_signals = Column(JSON, default=list)
    keywords = Column(JSON, default=list)
    messaging_angles = Column(JSON, default=list)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="icp_profiles")
    analysis = relationship("WebsiteAnalysis", back_populates="icp_profiles")


class Lead(Base):
    __tablename__ = "leads"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    icp_id = Column(Integer, ForeignKey("icp_profiles.id", ondelete="SET NULL"), nullable=True)
    business_name = Column(String(255), nullable=False, index=True)
    website = Column(String(500), default="")
    email = Column(String(255), default="", index=True)
    email_verified = Column(String(32), default="unverified")  # verified | invalid | risky | unverified
    phone = Column(String(64), default="")
    whatsapp_number = Column(String(64), default="")
    location = Column(String(255), default="")
    industry = Column(String(128), default="")
    business_category = Column(String(128), default="")
    company_size = Column(String(64), default="")
    decision_maker_name = Column(String(255), default="")
    decision_maker_role = Column(String(255), default="")
    company_info = Column(Text, default="")
    source = Column(String(128), default="manual")
    source_url = Column(String(500), default="")
    score = Column(Integer, default=0, nullable=False)
    score_reasons = Column(JSON, default=list)
    status = Column(String(32), default="new", nullable=False, index=True)
    tags = Column(JSON, default=list)
    follow_up_at = Column(DateTime(timezone=True), nullable=True)
    duplicate_hash = Column(String(128), index=True, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user = relationship("User", back_populates="leads")
    notes = relationship("LeadNote", back_populates="lead", cascade="all, delete-orphan")


class LeadNote(Base):
    __tablename__ = "lead_notes"

    id = Column(Integer, primary_key=True, index=True)
    lead_id = Column(Integer, ForeignKey("leads.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    lead = relationship("Lead", back_populates="notes")


class Campaign(Base):
    __tablename__ = "campaigns"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    icp_id = Column(Integer, ForeignKey("icp_profiles.id", ondelete="SET NULL"), nullable=True)
    name = Column(String(255), nullable=False)
    channel = Column(String(32), default="email", nullable=False)  # email | whatsapp | multi
    status = Column(String(32), default="draft", nullable=False)  # draft | active | paused | completed
    subject_template = Column(String(500), default="")
    body_template = Column(Text, default="")
    whatsapp_template = Column(Text, default="")
    follow_up_days = Column(JSON, default=lambda: [3, 7, 14])
    daily_limit = Column(Integer, default=50)
    total_leads = Column(Integer, default=0)
    sent_count = Column(Integer, default=0)
    opened_count = Column(Integer, default=0)
    replied_count = Column(Integer, default=0)
    meetings_booked = Column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user = relationship("User", back_populates="campaigns")
    campaign_leads = relationship("CampaignLead", back_populates="campaign", cascade="all, delete-orphan")


class CampaignLead(Base):
    __tablename__ = "campaign_leads"

    id = Column(Integer, primary_key=True, index=True)
    campaign_id = Column(Integer, ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False, index=True)
    lead_id = Column(Integer, ForeignKey("leads.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(32), default="pending", nullable=False)
    personalized_subject = Column(String(500), default="")
    personalized_email = Column(Text, default="")
    personalized_whatsapp = Column(Text, default="")
    personalized_followup = Column(Text, default="")
    calling_script = Column(Text, default="")
    last_sent_at = Column(DateTime(timezone=True), nullable=True)
    next_follow_up_at = Column(DateTime(timezone=True), nullable=True)
    reply_text = Column(Text, default="")
    ai_reply_suggestion = Column(Text, default="")
    meeting_time = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    campaign = relationship("Campaign", back_populates="campaign_leads")
    lead = relationship("Lead")


class OutreachMessage(Base):
    __tablename__ = "outreach_messages"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    campaign_id = Column(Integer, ForeignKey("campaigns.id", ondelete="SET NULL"), nullable=True, index=True)
    lead_id = Column(Integer, ForeignKey("leads.id", ondelete="CASCADE"), nullable=False, index=True)
    channel = Column(String(32), nullable=False)  # email | whatsapp
    direction = Column(String(16), default="outbound", nullable=False)  # outbound | inbound
    subject = Column(String(500), default="")
    body = Column(Text, nullable=False)
    provider = Column(String(64), default="")
    provider_message_id = Column(String(255), default="")
    status = Column(String(32), default="queued", nullable=False)
    error_message = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class PricingPlan(Base):
    __tablename__ = "pricing_plans"

    id = Column(Integer, primary_key=True, index=True)
    slug = Column(String(64), unique=True, nullable=False)
    name = Column(String(128), nullable=False)
    monthly_price_usd = Column(Float, default=0.0, nullable=False)
    monthly_price_inr = Column(Float, default=0.0, nullable=False)
    credits_included = Column(Integer, default=0, nullable=False)
    description = Column(Text, default="")
    features = Column(JSON, default=list)
    is_active = Column(Boolean, default=True, nullable=False)
    sort_order = Column(Integer, default=0, nullable=False)


class CreditTransaction(Base):
    __tablename__ = "credit_transactions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    amount = Column(Integer, nullable=False)  # positive for credit, negative for debit
    transaction_type = Column(String(64), nullable=False)  # trial_bonus | purchase | subscription | usage | admin_adjustment
    description = Column(String(500), default="")
    payment_provider = Column(String(64), default="")  # stripe | razorpay | system
    payment_ref = Column(String(255), default="")
    amount_usd = Column(Float, default=0.0)
    status = Column(String(32), default="completed")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="transactions")


class APIUsageLog(Base):
    __tablename__ = "api_usage_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    provider = Column(String(64), nullable=False, index=True)
    endpoint = Column(String(255), nullable=False)
    credits_used = Column(Integer, default=0)
    status_code = Column(Integer, default=200)
    latency_ms = Column(Integer, default=0)
    error_message = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class SystemSetting(Base):
    __tablename__ = "system_settings"

    key = Column(String(128), primary_key=True)
    value = Column(Text, nullable=False)
    description = Column(String(500), default="")
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class UserIntegration(Base):
    __tablename__ = "user_integrations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    provider = Column(String(64), nullable=False)
    is_enabled = Column(Boolean, default=False, nullable=False)
    config_json = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
