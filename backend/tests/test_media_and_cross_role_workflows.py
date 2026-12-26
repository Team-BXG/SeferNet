import io
from sqlalchemy import select
from app.models.governance import AuditLog
from tests.conftest import login_headers

VALID_PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc`\x00\x00\x00\x02\x00\x01"
    b"\xe2!\xbc3\x00\x00\x00\x00IEND\xaeB`\x82"
)


def test_image_upload_validation_persistence_and_authorized_retrieval(client, seeded_world):
    res1_headers = login_headers(client, "res1@test.et")

    # 1. Reject unsupported file type
    bad_type = client.post(
        "/api/v1/media/upload",
        files={"file": ("script.txt", io.BytesIO(b"hello"), "text/plain")},
        headers=res1_headers,
    )
    assert bad_type.status_code == 415

    # 2. Reject spoofed MIME type whose bytes do not match PNG signature
    spoofed = client.post(
        "/api/v1/media/upload",
        files={"file": ("fake.png", io.BytesIO(b"not-a-real-png"), "image/png")},
        headers=res1_headers,
    )
    assert spoofed.status_code == 415

    # 3. Reject empty file
    empty = client.post(
        "/api/v1/media/upload",
        files={"file": ("empty.png", io.BytesIO(b""), "image/png")},
        headers=res1_headers,
    )
    assert empty.status_code == 400

    # 4. Reject oversized (> 5 MB)
    oversized = client.post(
        "/api/v1/media/upload",
        files={"file": ("huge.png", io.BytesIO(b"\x89PNG\r\n\x1a\n" + b"0" * (5 * 1024 * 1024 + 10)), "image/png")},
        headers=res1_headers,
    )
    assert oversized.status_code == 413

    # 5. Valid PNG upload persists and returns authorized URL
    up = client.post(
        "/api/v1/media/upload?entity_type=SAFETY",
        files={"file": ("hazard.png", io.BytesIO(VALID_PNG_BYTES), "image/png")},
        headers=res1_headers,
    )
    assert up.status_code == 201
    media_url = up.json()["url"]
    assert media_url.startswith("/api/v1/media/files/")

    # 6. Unauthenticated media retrieval must be rejected (401)
    assert client.get(media_url).status_code == 401

    # 7. Authorized retrieval via Bearer header or query token succeeds (200)
    assert client.get(media_url, headers=res1_headers).status_code == 200
    token = res1_headers["Authorization"].split(" ")[1]
    assert client.get(f"{media_url}?token={token}").status_code == 200

    # 8. Attach uploaded image to Safety, Lost & Found, Marketplace, and Profile
    s = client.post(
        "/api/v1/safety-alerts",
        json={
            "incident_type": "HAZARD",
            "severity": "MEDIUM",
            "title": "Broken Drain Cover With Photo",
            "description": "Uploaded photo evidence of damaged drain cover.",
            "area_text": "Block 2",
            "image_url": media_url,
        },
        headers=res1_headers,
    )
    assert s.status_code == 201 and s.json()["image_url"] == media_url

    lf = client.post(
        "/api/v1/lost-found",
        json={
            "report_type": "FOUND",
            "item_category": "KEYS",
            "title": "Found Keys With Photo",
            "description": "Found blue keychain near bakery.",
            "area_text": "Bakery",
            "image_url": media_url,
        },
        headers=res1_headers,
    )
    assert lf.status_code == 201 and lf.json()["image_url"] == media_url

    mkt = client.post(
        "/api/v1/marketplace",
        json={
            "listing_type": "GOODS",
            "category": "Food & Produce",
            "title": "Gojjam Honey With Photo",
            "description": "Pure 1kg honey jar with photo.",
            "price_etb": "950.00",
            "is_negotiable": False,
            "pickup_area": "Block 2",
            "image_url": media_url,
        },
        headers=res1_headers,
    )
    assert mkt.status_code == 201 and mkt.json()["image_url"] == media_url

    prof = client.patch("/api/v1/users/me", json={"avatar_url": media_url}, headers=res1_headers)
    assert prof.status_code == 200 and prof.json()["avatar_url"] == media_url


def test_complete_cross_role_workflows_a_through_n(client, db, seeded_world):
    admin_h = login_headers(client, "admin@test.et")
    mod_h = login_headers(client, "mod@test.et")
    coord_h = login_headers(client, "coord@test.et")
    res1_h = login_headers(client, "res1@test.et")
    res2_h = login_headers(client, "res2@test.et")
    unv_h = login_headers(client, "unv@test.et")

    # A & B: Admin approves unverified resident -> resident logs in and gets access
    pending = client.get("/api/v1/admin/memberships?verification_status=PENDING", headers=admin_h).json()
    assert len(pending) == 1
    assert client.patch(
        f"/api/v1/admin/memberships/{pending[0]['id']}/decision",
        json={"verification_status": "APPROVED", "reason": "Confirmed Kebele 14 resident"},
        headers=admin_h,
    ).status_code == 200
    assert client.get("/api/v1/posts", headers=login_headers(client, "unv@test.et")).status_code == 200

    # C, D & E: Coordinator publishes Edir notice -> Residents view & respond -> Coordinator sees responses
    edir = client.post(
        "/api/v1/coordination",
        json={
            "category": "EDIR",
            "title": "Selam Edir Monthly Assembly",
            "description": "Monthly tent & chair logistics review.",
            "organizer_name": "Edir Lead",
            "venue_area": "Edir Hall",
            "support_needed": "2 volunteers",
        },
        headers=coord_h,
    )
    assert edir.status_code == 201
    edir_id = edir.json()["id"]
    assert client.put(
        f"/api/v1/coordination/{edir_id}/respond",
        json={"response_type": "VOLUNTEERING", "note": "Will assist"},
        headers=res1_h,
    ).status_code == 200
    responses = client.get(f"/api/v1/coordination/{edir_id}/responses", headers=coord_h).json()
    assert len(responses) == 1 and responses[0]["response_type"] == "VOLUNTEERING"

    # F, G & H: Resident creates safety report -> Moderator verifies -> Resident sees VERIFIED status
    safety = client.post(
        "/api/v1/safety-alerts",
        json={
            "incident_type": "UTILITY_DANGER",
            "severity": "HIGH",
            "title": "Sparking Pole Near Market",
            "description": "Electrical spark observed on pole near market.",
            "area_text": "Market Junction",
        },
        headers=res1_h,
    ).json()
    assert safety["verification_status"] == "UNVERIFIED"
    assert client.patch(
        f"/api/v1/safety-alerts/{safety['id']}/review",
        json={"verification_status": "VERIFIED", "lifecycle_status": "ACTIVE", "reason": "Confirmed by patrol"},
        headers=mod_h,
    ).status_code == 200
    updated_safety = client.get(f"/api/v1/safety-alerts/{safety['id']}", headers=res1_h).json()
    assert updated_safety["verification_status"] == "VERIFIED"

    # I, J & K: Seller posts listing -> Buyer discovers & contacts seller -> Exchange messages
    listing = client.post(
        "/api/v1/marketplace",
        json={
            "listing_type": "GOODS",
            "category": "Produce",
            "title": "Fresh White Honey 1kg",
            "description": "Harvested from Gojjam this week.",
            "price_etb": "950.00",
            "is_negotiable": False,
            "pickup_area": "Block 2",
        },
        headers=res2_h,
    ).json()
    discovered = client.get("/api/v1/marketplace?q=Honey", headers=res1_h).json()["items"]
    assert len(discovered) == 1
    conv = client.post(f"/api/v1/marketplace/{listing['id']}/inquire", headers=res1_h).json()
    assert client.post(
        f"/api/v1/chats/{conv['id']}/messages",
        json={"body": "Can I pick up at 5 PM?"},
        headers=res1_h,
    ).status_code == 201
    assert client.post(
        f"/api/v1/chats/{conv['id']}/messages",
        json={"body": "Yes, 5 PM works at Block 2 bakery."},
        headers=res2_h,
    ).status_code == 201
    msgs = client.get(f"/api/v1/chats/{conv['id']}/messages", headers=res1_h).json()
    assert len(msgs) == 3

    # L: Admin publishes official announcement -> Residents receive notification
    off = client.post(
        "/api/v1/posts",
        json={
            "category": "UTILITIES_INFRASTRUCTURE",
            "title": "Official Water Schedule",
            "body": "Water active until 6 PM.",
            "is_official": True,
        },
        headers=admin_h,
    )
    assert off.status_code == 201
    notifs = client.get("/api/v1/notifications", headers=res1_h).json()
    assert any("Official Water Schedule" in n["title"] for n in notifs["items"])

    # M: Unauthorized users prevented from privileged actions
    assert client.post(
        "/api/v1/posts",
        json={"category": "GENERAL", "title": "Spoof", "body": "Fake official", "is_official": True},
        headers=res1_h,
    ).status_code == 403
    assert client.get("/api/v1/admin/memberships", headers=mod_h).status_code == 403
    assert client.get("/api/v1/moderation/reports", headers=res1_h).status_code == 403

    # N: Relevant actions recorded in immutable audit log
    logs = db.scalars(select(AuditLog)).all()
    action_types = {l.action_type for l in logs}
    assert {
        "MEMBERSHIP_APPROVED",
        "COORDINATION_NOTICE_CREATED",
        "SAFETY_REPORT_REVIEWED",
        "OFFICIAL_ANNOUNCEMENT_PUBLISHED",
    }.issubset(action_types)
