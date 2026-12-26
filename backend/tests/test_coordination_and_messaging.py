from tests.conftest import login_headers


def test_coordination_hub_and_direct_messaging_with_blocks(client, seeded_world):
    coord_headers = login_headers(client, "coord@test.et")
    res1_headers = login_headers(client, "res1@test.et")
    res2_headers = login_headers(client, "res2@test.et")
    mod_headers = login_headers(client, "mod@test.et")

    # BR-011: Reject financial payment solicitation in Edir/Ekub notice
    bad_ekub = client.post(
        "/api/v1/coordination",
        json={
            "category": "EKUB",
            "title": "Ekub Send Money Collection",
            "description": "Please send money via bank account for this week's Ekub.",
            "organizer_name": "Tesfaye",
            "venue_area": "Square",
        },
        headers=coord_headers,
    )
    assert bad_ekub.status_code == 422

    # Valid Funeral / Edir notice generates notifications and accepts participation responses
    notice = client.post(
        "/api/v1/coordination",
        json={
            "category": "FUNERAL",
            "title": "Bereavement Gathering — Block 5",
            "description": "Community support and tent setup for neighborhood family.",
            "organizer_name": "Edir Committee",
            "venue_area": "Block 5",
            "support_needed": "Chairs and tea service volunteers",
        },
        headers=coord_headers,
    )
    assert notice.status_code == 201
    n_id = notice.json()["id"]

    # Resident responds and updates response
    resp1 = client.put(
        f"/api/v1/coordination/{n_id}/respond",
        json={"response_type": "VOLUNTEERING", "note": "Bringing 4 chairs"},
        headers=res1_headers,
    )
    assert resp1.status_code == 200
    assert resp1.json()["volunteering_count"] == 1

    resp2 = client.put(
        f"/api/v1/coordination/{n_id}/respond",
        json={"response_type": "PARTICIPATING", "note": "Attending afternoon"},
        headers=res1_headers,
    )
    assert resp2.json()["volunteering_count"] == 0
    assert resp2.json()["participating_count"] == 1

    # Coordinator can view participation responses
    list_r = client.get(f"/api/v1/coordination/{n_id}/responses", headers=coord_headers)
    assert list_r.status_code == 200
    assert len(list_r.json()) == 1

    # Direct messaging: create, retrieve, unread, participant guard, blocking
    conv = client.post(
        "/api/v1/chats",
        json={
            "recipient_id": str(seeded_world["res2"].id),
            "category": "GENERAL",
            "initial_message": "Hello neighbor!",
        },
        headers=res1_headers,
    )
    assert conv.status_code == 201
    conv_id = conv.json()["id"]

    # Unrelated user (mod) cannot read or send in private conversation
    assert client.get(f"/api/v1/chats/{conv_id}/messages", headers=mod_headers).status_code == 403
    assert client.post(f"/api/v1/chats/{conv_id}/messages", json={"body": "Intrude"}, headers=mod_headers).status_code == 403

    # Recipient sees unread count == 1, then reads and unread drops to 0
    res2_chats = client.get("/api/v1/chats?category=GENERAL", headers=res2_headers).json()
    assert res2_chats[0]["unread_count"] == 1
    msgs = client.get(f"/api/v1/chats/{conv_id}/messages", headers=res2_headers)
    assert msgs.status_code == 200 and len(msgs.json()) == 1
    res2_chats_after = client.get("/api/v1/chats?category=GENERAL", headers=res2_headers).json()
    assert res2_chats_after[0]["unread_count"] == 0

    # Block user -> sending rejected immediately (BR-019)
    assert client.put(f"/api/v1/users/{seeded_world['res1'].id}/block", json={"reason": "Spam"}, headers=res2_headers).status_code == 200
    assert client.post(f"/api/v1/chats/{conv_id}/messages", json={"body": "Are you there?"}, headers=res1_headers).status_code == 403
