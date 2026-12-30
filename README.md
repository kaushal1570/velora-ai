# Velora AI — Autonomous B2B Lead Generation & Outbound SaaS

Velora AI is a full-stack B2B AI lead generation, customer research, CRM, and multi-channel outbound automation platform inspired by the warm-minimalist UI/UX of Explee.

## Tech Stack
- **Frontend**: React 19 + Vite + TypeScript + Tailwind CSS v4 + Lucide + Recharts
- **Backend**: Python FastAPI + SQLAlchemy 2.0 + Alembic + Pydantic v2 + JWT Auth (`bcrypt` + `python-jose`)
- **Database**: PostgreSQL 16
- **Background Processing**: Redis + Celery (`app/celery_app.py`)
- **Integrations**: Groq AI (`llama-3.3-70b-versatile`), Google Places API (New), OpenStreetMap Nominatim, Hunter.io, Apollo.io, Abstract Email Verification, Resend, SendGrid, Official Meta WhatsApp Cloud API, Stripe, and Razorpay.

## Core Features
1. **Explee-Inspired Landing Page**: Sticky glassmorphic navbar, converging radial network particle canvas, rotating stat pill, live website URL analyzer (`Find My Leads`), `"I don't have a website"` modal, 4-column case study grid, gliding testimonial marquee, 6-card sticky stacking pipeline deck, interactive pay-as-you-go pricing slider + subscription plans, 8-item FAQ accordion, footer, and floating support widget.
2. **Core AI Engine**: Live website scraping & analysis, AI ICP research, real business discovery (zero fake leads), 0–100 lead scoring with transparent reasons, AI personalization (cold emails, subject lines, WhatsApp messages, follow-ups, 30-second calling scripts), AI reply suggestions, and AI sales assistant.
3. **12-Section User Dashboard & Full CRM**: Overview, Find Leads, AI Research, My Leads (CRM with slide-over profile, notes, tags, follow-up reminders, search/filters, bulk actions, duplicate detection, CSV & Excel `.xlsx` export), Campaigns, Email Outreach, WhatsApp Outreach, AI Assistant, Analytics, Credits & Billing, Integrations, Settings.
4. **Admin Panel**: Manage users, subscriptions, and credits; configure pricing plans & credit costs; monitor API usage logs; view all platform campaigns; revenue analytics; system settings.

## Local Setup Instructions

### 1. Environment Variables
```bash
cp .env.example .env
# Edit .env and add your API keys (GROQ_API_KEY, GOOGLE_PLACES_API_KEY, RESEND_API_KEY, etc.)
```

### 2. PostgreSQL & Redis
Ensure PostgreSQL (`velora_db`) and Redis are running:
```bash
sudo service postgresql start
sudo service redis-server start
```

### 3. Backend (FastAPI + Alembic)
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
Optional Celery worker for scheduled campaign batches:
```bash
celery -A app.celery_app.celery_app worker --loglevel=info
```

### 4. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### Default Admin Credentials
- **Email**: `admin@velora.ai`
- **Password**: `Admin@Velora2026!` (override via `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env`)

### Running Tests
```bash
cd backend
./.venv/bin/pytest -v
```
