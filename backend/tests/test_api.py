import uuid
from fastapi.testclient import TestClient

from app.main import app


def test_full_saas_lifecycle():
    with TestClient(app) as client:
        # 1. Health check
        r = client.get("/api/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

        # 2. Public pricing plans
        r = client.get("/api/billing/plans")
        assert r.status_code == 200
        plans = r.json()["plans"]
        assert len(plans) >= 4

        # 3. Register new user & verify 30 free trial credits
        email = f"founder_{uuid.uuid4().hex[:8]}@example.com"
        r = client.post(
            "/api/auth/register",
            json={
                "email": email,
                "password": "StrongPassword123!",
                "full_name": "Test Founder",
                "company_name": "Acme AI",
                "website_url": "https://example.com",
            },
        )
        assert r.status_code == 201, r.text
        token = r.json()["access_token"]
        user = r.json()["user"]
        assert user["credits_balance"] == 30
        headers = {"Authorization": f"Bearer {token}"}

        # 4. Website Analysis (real HTTP scrape + AI/extractor)
        r = client.post("/api/ai/analyze-website", json={"url": "https://example.com"}, headers=headers)
        assert r.status_code == 200, r.text
        analysis = r.json()
        assert analysis["id"] > 0
        assert analysis["company_name"]

        # 5. Generate ICP
        r = client.post(
            "/api/ai/generate-icp",
            json={"analysis_id": analysis["id"], "ideal_customer_hint": "B2B SaaS", "geography": "India, USA"},
            headers=headers,
        )
        assert r.status_code == 200, r.text
        icp = r.json()
        assert len(icp["industries"]) > 0

        # 6. Create Lead + Score + Duplicate Detection
        lead_payload = {
            "business_name": f"TestCorp {uuid.uuid4().hex[:6]}",
            "website": f"https://testcorp-{uuid.uuid4().hex[:6]}.com",
            "email": f"ceo@testcorp-{uuid.uuid4().hex[:6]}.com",
            "phone": "+919876543210",
            "location": "Bengaluru, India",
            "industry": "Software & SaaS",
            "decision_maker_name": "Riya Verma",
            "decision_maker_role": "Founder",
        }
        r = client.post("/api/leads", json=lead_payload, headers=headers)
        assert r.status_code == 201, r.text
        lead = r.json()
        assert 0 <= lead["score"] <= 100
        assert len(lead["score_reasons"]) >= 2

        # Duplicate detection check
        r_dup = client.post("/api/leads", json=lead_payload, headers=headers)
        assert r_dup.status_code == 409

        # Notes & Email verification
        r = client.post(f"/api/leads/{lead['id']}/notes", json={"content": "Strong fit for Q1"}, headers=headers)
        assert r.status_code == 201
        r = client.post(f"/api/leads/{lead['id']}/verify-email", headers=headers)
        assert r.status_code == 200

        # CSV & Excel exports
        r_csv = client.get("/api/leads/export/csv", headers=headers)
        assert r_csv.status_code == 200
        assert "Business Name" in r_csv.text
        r_xlsx = client.get("/api/leads/export/xlsx", headers=headers)
        assert r_xlsx.status_code == 200
        assert len(r_xlsx.content) > 1000

        # 7. AI Personalization (Email, Subject, WhatsApp, Follow-up, Call Script)
        r = client.post(f"/api/ai/personalize/{lead['id']}", json={}, headers=headers)
        assert r.status_code == 200, r.text
        pers = r.json()
        assert pers["subject_line"]
        assert pers["cold_email"]
        assert pers["whatsapp_message"]
        assert pers["follow_up_email"]
        assert pers["calling_script"]

        # 8. Campaign + Attach Lead + Reply Suggestion + Book Meeting
        r = client.post("/api/campaigns", json={"name": "Q1 SaaS Outbound", "channel": "email"}, headers=headers)
        assert r.status_code == 201
        camp_id = r.json()["id"]

        r = client.post(
            f"/api/campaigns/{camp_id}/add-leads",
            json={"lead_ids": [lead["id"]], "auto_personalize": True},
            headers=headers,
        )
        assert r.status_code == 200
        assert r.json()["added"] == 1

        detail = client.get(f"/api/campaigns/{camp_id}", headers=headers).json()
        cl_id = detail["leads"][0]["campaign_lead_id"]

        r = client.post(
            f"/api/campaigns/{camp_id}/leads/{cl_id}/record-reply",
            json={"reply_text": "Sounds interesting, can you send pricing and a calendar link?"},
            headers=headers,
        )
        assert r.status_code == 200
        assert r.json()["ai_reply_suggestion"]

        r = client.post(
            f"/api/campaigns/{camp_id}/leads/{cl_id}/book-meeting",
            json={"meeting_time": "2026-12-31T14:00:00Z"},
            headers=headers,
        )
        assert r.status_code == 200
        assert r.json()["booked"] is True

        # 9. Analytics & Integrations Status
        r = client.get("/api/analytics/overview", headers=headers)
        assert r.status_code == 200
        assert r.json()["total_meetings"] >= 1

        r = client.get("/api/integrations/status", headers=headers)
        assert r.status_code == 200
        assert len(r.json()["providers"]) == 9

        # 10. Admin Panel Auth & Endpoints
        r = client.post(
            "/api/auth/login",
            json={"email": "admin@velora.ai", "password": "Admin@Velora2026!"},
        )
        assert r.status_code == 200, r.text
        admin_headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
        assert client.get("/api/admin/overview", headers=admin_headers).status_code == 200
        assert client.get("/api/admin/users", headers=admin_headers).status_code == 200
        assert client.get("/api/admin/api-usage", headers=admin_headers).status_code == 200
        assert client.get("/api/admin/settings", headers=admin_headers).status_code == 200
