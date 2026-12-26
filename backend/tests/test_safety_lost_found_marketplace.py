from datetime import datetime, timedelta, timezone
from app.models.lost_found import LostFoundReport
from app.services.lost_found_service import expire_stale_lost_found_reports
from tests.conftest import login_headers


def test_safety_lost_found_and_marketplace_workflows(client, db, seeded_world):
    res1_headers = login_headers(client, "res1@test.et")
    res2_headers = login_headers(client, "res2@test.et")
    mod_headers = login_headers(client, "mod@test.et")

    # 1. Safety: new report starts UNVERIFIED; COI blocks self-review; moderator verifies with reason
    s_resp = client.post(
        "/api/v1/safety-alerts",
        json={
            "incident_type": "HAZARD",
            "severity": "HIGH",
            "title": "Open Manhole Near Market",
            "description": "Unmarked open manhole cover near central junction.",
            "area_text": "Central Junction",
        },
        headers=res1_headers,
    )
    assert s_resp.status_code == 201
    assert s_resp.json()["verification_status"] == "UNVERIFIED"
    s_id = s_resp.json()["id"]

    # Moderator submits own safety report -> cannot review own report (BR-020)
    mod_alert = client.post(
        "/api/v1/safety-alerts",
        json={
            "incident_type": "HAZARD",
            "severity": "LOW",
            "title": "Broken Lamp",
            "description": "Lamp #3 is off near block 1.",
            "area_text": "Block 1",
        },
        headers=mod_headers,
    ).json()
    assert (
        client.patch(
            f"/api/v1/safety-alerts/{mod_alert['id']}/review",
            json={"verification_status": "VERIFIED", "reason": "Self verify attempt"},
            headers=mod_headers,
        ).status_code
        == 403
    )

    # Moderator verifies res1's safety alert
    verified = client.patch(
        f"/api/v1/safety-alerts/{s_id}/review",
        json={"verification_status": "VERIFIED", "lifecycle_status": "RESOLVED", "reason": "Barrier placed by Kebele"},
        headers=mod_headers,
    )
    assert verified.status_code == 200
    assert verified.json()["verification_status"] == "VERIFIED"
    assert verified.json()["lifecycle_status"] == "RESOLVED"

    # 2. Lost & Found: ID redaction, valid/invalid transitions, auto-expiry
    lf = client.post(
        "/api/v1/lost-found",
        json={
            "report_type": "FOUND",
            "item_category": "ID_DOCUMENTS",
            "title": "Found Kebele ID",
            "description": "Found ID with number 123456789 near bakery.",
            "area_text": "Bakery Corner",
        },
        headers=res1_headers,
    )
    assert lf.status_code == 201
    assert "[REDACTED-ID]" in lf.json()["description"]
    lf_id = lf.json()["id"]

    assert client.patch(f"/api/v1/lost-found/{lf_id}/status", json={"lifecycle_status": "CLAIMED"}, headers=res1_headers).status_code == 200
    assert client.patch(f"/api/v1/lost-found/{lf_id}/status", json={"lifecycle_status": "RESOLVED"}, headers=res1_headers).status_code == 200
    # Invalid transition from RESOLVED -> OPEN
    assert client.patch(f"/api/v1/lost-found/{lf_id}/status", json={"lifecycle_status": "OPEN"}, headers=res1_headers).status_code == 400

    # Auto-expiry check
    lf_stale = client.post(
        "/api/v1/lost-found",
        json={
            "report_type": "LOST",
            "item_category": "KEYS",
            "title": "Old Lost Key",
            "description": "Silver key lost near market entrance.",
            "area_text": "Market Gate",
        },
        headers=res2_headers,
    ).json()
    row = db.get(LostFoundReport, lf_stale["id"])
    row.expires_at = datetime.now(timezone.utc) - timedelta(days=1)
    db.commit()
    expired_count = expire_stale_lost_found_reports(db)
    assert expired_count >= 1
    assert client.get(f"/api/v1/lost-found/{lf_stale['id']}", headers=res2_headers).json()["lifecycle_status"] == "EXPIRED"

    # 3. Marketplace: create, update lifecycle, ownership, contact seller
    mkt = client.post(
        "/api/v1/marketplace",
        json={
            "listing_type": "GOODS",
            "category": "Food & Produce",
            "title": "Pure Gojjam Honey",
            "description": "1kg fresh jar of white honey.",
            "price_etb": "950.00",
            "is_negotiable": False,
            "pickup_area": "Block 2",
        },
        headers=res2_headers,
    )
    assert mkt.status_code == 201
    mkt_id = mkt.json()["id"]

    # Non-seller cannot modify listing
    assert client.patch(f"/api/v1/marketplace/{mkt_id}", json={"listing_status": "SOLD"}, headers=res1_headers).status_code == 403

    # Buyer contacts seller -> opens MARKETPLACE contextual conversation
    inquire = client.post(f"/api/v1/marketplace/{mkt_id}/inquire", headers=res1_headers)
    assert inquire.status_code == 201
    assert inquire.json()["category"] == "MARKETPLACE"
    assert inquire.json()["context_id"] == mkt_id

    # Seller marks RESERVED then SOLD
    assert client.patch(f"/api/v1/marketplace/{mkt_id}", json={"listing_status": "RESERVED"}, headers=res2_headers).status_code == 200
    assert client.patch(f"/api/v1/marketplace/{mkt_id}", json={"listing_status": "SOLD"}, headers=res2_headers).status_code == 200
