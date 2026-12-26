from sqlalchemy import select
from app.models.user import User
from tests.conftest import login_headers


def test_register_duplicate_and_argon2_hash(client, db):
    payload = {
        "full_name": "Hanna Tesfaye",
        "email": "hanna@test.et",
        "phone_number": "+251911223344",
        "password": "MyPassword123!",
        "confirm_password": "MyPassword123!",
        "preferred_language": "en",
    }
    res = client.post("/api/v1/auth/register", json=payload)
    assert res.status_code == 201
    data = res.json()
    assert data["user"]["account_status"] == "UNVERIFIED"
    assert "access_token" in data

    user_row = db.scalars(select(User).where(User.email == "hanna@test.et")).first()
    assert user_row is not None
    assert user_row.password_hash != "MyPassword123!"
    assert user_row.password_hash.startswith("$argon2")

    dup = client.post("/api/v1/auth/register", json=payload)
    assert dup.status_code == 409


def test_login_invalid_refresh_recovery_and_logout(client, seeded_world):
    bad = client.post("/api/v1/auth/login", json={"identifier": "res1@test.et", "password": "wrong"})
    assert bad.status_code == 401

    good = client.post("/api/v1/auth/login", json={"identifier": "res1@test.et", "password": "StrongPass123!"})
    assert good.status_code == 200
    refresh_token = good.json()["refresh_token"]
    access_token = good.json()["access_token"]

    refreshed = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert refreshed.status_code == 200
    new_refresh = refreshed.json()["refresh_token"]

    # Old refresh token was rotated/revoked
    reused = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert reused.status_code == 401

    # Password recovery
    rec = client.post("/api/v1/auth/password-recovery", json={"identifier": "res1@test.et"})
    assert rec.status_code == 200
    otp = rec.json()["dev_otp_preview"]
    assert otp is not None

    reset = client.post(
        "/api/v1/auth/password-reset",
        json={
            "identifier": "res1@test.et",
            "otp_code": otp,
            "new_password": "NewPassword456!",
            "confirm_password": "NewPassword456!",
        },
    )
    assert reset.status_code == 200

    # Logout with valid token
    headers = login_headers(client, "res1@test.et", "NewPassword456!")
    out = client.post("/api/v1/auth/logout", json={}, headers=headers)
    assert out.status_code == 200
    # Old rotated refresh token must now be invalid too
    after_logout = client.post("/api/v1/auth/refresh", json={"refresh_token": new_refresh})
    assert after_logout.status_code == 401


def test_membership_lifecycle_unverified_approve_suspend_reject(client, seeded_world):
    k14 = seeded_world["k14"]
    k07 = seeded_world["k07"]
    unv_headers = login_headers(client, "unv@test.et")
    admin_headers = login_headers(client, "admin@test.et")

    # Unverified user cannot read Kebele 14 feed
    blocked_feed = client.get("/api/v1/posts", headers=unv_headers)
    assert blocked_feed.status_code == 403

    # Unverified user requests Kebele 07 too
    join_k07 = client.post(f"/api/v1/neighborhoods/{k07.id}/join", json={"request_note": "Work near K07"}, headers=unv_headers)
    assert join_k07.status_code == 201

    # Admin lists pending memberships in Kebele 14 and approves
    pending = client.get("/api/v1/admin/memberships?verification_status=PENDING", headers=admin_headers)
    assert pending.status_code == 200
    m_id = pending.json()[0]["id"]

    approved = client.patch(
        f"/api/v1/admin/memberships/{m_id}/decision",
        json={"verification_status": "APPROVED", "reason": "Verified Kebele 14 resident"},
        headers=admin_headers,
    )
    assert approved.status_code == 200
    assert approved.json()["verification_status"] == "APPROVED"

    # Now user can read Kebele 14 feed
    ok_feed = client.get("/api/v1/posts", headers=unv_headers)
    assert ok_feed.status_code == 200

    # Admin suspends membership -> access immediately revoked
    suspended = client.patch(
        f"/api/v1/admin/memberships/{m_id}/decision",
        json={"verification_status": "SUSPENDED", "reason": "Temporary suspension check"},
        headers=admin_headers,
    )
    assert suspended.status_code == 200
    revoked_feed = client.get("/api/v1/posts", headers=unv_headers)
    assert revoked_feed.status_code == 403


def test_login_rate_limit_enforced(client, seeded_world):
    statuses = []
    for _ in range(16):
        r = client.post("/api/v1/auth/login", json={"identifier": "res1@test.et", "password": "wrong-password"})
        statuses.append(r.status_code)
    assert statuses[:15] == [401] * 15
    assert statuses[15] == 429
    assert "Too many login attempts" in r.json()["detail"]
