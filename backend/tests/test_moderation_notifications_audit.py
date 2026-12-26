from tests.conftest import login_headers


def test_moderation_coi_notifications_and_audit_trail(client, seeded_world):
    res1_headers = login_headers(client, "res1@test.et")
    res2_headers = login_headers(client, "res2@test.et")
    mod_headers = login_headers(client, "mod@test.et")
    admin_headers = login_headers(client, "admin@test.et")

    # Mod creates a post; res1 reports it -> mod CANNOT adjudicate report targeting own post (BR-020)
    mod_post = client.post(
        "/api/v1/posts",
        json={"category": "GENERAL", "title": "Mod Post", "body": "Sample post by moderator."},
        headers=mod_headers,
    ).json()

    rep_mod = client.post(
        "/api/v1/moderation/reports",
        json={"target_type": "POST", "target_id": mod_post["id"], "reason": "MISINFORMATION", "details": "Needs review"},
        headers=res1_headers,
    )
    assert rep_mod.status_code == 201
    rep_mod_id = rep_mod.json()["id"]

    coi_attempt = client.post(
        f"/api/v1/moderation/reports/{rep_mod_id}/decide",
        json={"action": "DISMISS", "reason": "Trying to dismiss own report"},
        headers=mod_headers,
    )
    assert coi_attempt.status_code == 403

    # Admin adjudicates instead -> succeeds & creates audit log + notification
    admin_decide = client.post(
        f"/api/v1/moderation/reports/{rep_mod_id}/decide",
        json={"action": "HIDE_CONTENT", "reason": "Removed due to inaccuracy"},
        headers=admin_headers,
    )
    assert admin_decide.status_code == 200
    assert admin_decide.json()["status"] == "RESOLVED"

    # Moderator CAN adjudicate report on res2's post
    res2_post = client.post(
        "/api/v1/posts",
        json={"category": "GENERAL", "title": "Res2 Post", "body": "Another neighborhood post."},
        headers=res2_headers,
    ).json()
    rep_res2 = client.post(
        "/api/v1/moderation/reports",
        json={"target_type": "POST", "target_id": res2_post["id"], "reason": "SPAM", "details": "Duplicate spam"},
        headers=res1_headers,
    ).json()
    mod_decide = client.post(
        f"/api/v1/moderation/reports/{rep_res2['id']}/decide",
        json={"action": "DISMISS", "reason": "Reviewed and found valid local info"},
        headers=mod_headers,
    )
    assert mod_decide.status_code == 200

    # Role assignment + audit log verification
    res2_mem = [
        m for m in client.get("/api/v1/admin/memberships", headers=admin_headers).json()
        if m["user_id"] == str(seeded_world["res2"].id)
    ][0]
    role_up = client.patch(
        f"/api/v1/admin/memberships/{res2_mem['id']}/role",
        json={"role": "COORDINATOR", "reason": "Appointed Edir coordinator"},
        headers=admin_headers,
    )
    assert role_up.status_code == 200

    logs = client.get("/api/v1/moderation/audit-logs", headers=admin_headers).json()["items"]
    action_types = {l["action_type"] for l in logs}
    assert "MODERATION_HIDE_CONTENT" in action_types
    assert "MODERATION_DISMISS" in action_types
    assert "ROLE_ASSIGNED" in action_types

    # Notifications retrieve & mark read
    notifs = client.get("/api/v1/notifications", headers=res2_headers).json()
    assert notifs["unread_count"] >= 1
    mark_all = client.post("/api/v1/notifications/read", json={"mark_all": True}, headers=res2_headers).json()
    assert mark_all["unread_count"] == 0
