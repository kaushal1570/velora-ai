# Velora AI — Production Deployment Guide

## Option 1: Docker Compose (Single VPS / Render / Railway / DigitalOcean)
1. Copy `.env.example` to `.env` and populate production secrets:
   - `SECRET_KEY` (generate with `openssl rand -hex 32`)
   - `DATABASE_URL` (PostgreSQL connection string)
   - `REDIS_URL`, `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND`
   - `GROQ_API_KEY`, `GOOGLE_PLACES_API_KEY`, `RESEND_API_KEY` / `SENDGRID_API_KEY`
   - `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`
   - `STRIPE_SECRET_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`
2. Start all services:
   ```bash
   docker compose up -d --build
   ```
3. Run database migrations:
   ```bash
   docker compose exec backend alembic upgrade head
   ```

## Option 2: Managed Cloud Deployment
- **Frontend**: Deploy `frontend/` to Vercel, Cloudflare Pages, or Nginx static hosting (`npm run build` → `dist/`). Set `VITE_API_URL=https://api.yourdomain.com`.
- **Backend**: Deploy `backend/` on Google Cloud Run, Render, Fly.io, or AWS ECS with `uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4`.
- **Database**: Managed PostgreSQL (Neon, Supabase, Cloud SQL, or RDS).
- **Queue**: Managed Redis (Upstash / Memorystore) + Celery worker dyno (`celery -A app.celery_app.celery_app worker --loglevel=info`).

## Security Checklist
- Rotate `SECRET_KEY` and `ADMIN_PASSWORD` immediately in production.
- Configure HTTPS/TLS termination (Caddy, Nginx, or Cloud Load Balancer).
- Restrict `CORS` origins in `backend/app/main.py` to your production frontend domain.
- Verify Stripe (`STRIPE_WEBHOOK_SECRET`) and Meta WhatsApp (`WHATSAPP_VERIFY_TOKEN`) webhook signatures.
