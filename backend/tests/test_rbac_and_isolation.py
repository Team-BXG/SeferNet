from tests.conftest import login_headers


def test_rbac_official_post_coordination_moderation_and_isolation(client, seeded_world):
    res1_headers = login_headers(client, "res1@test.et")
    coord_headers = login_headers(client, "coord@test.et")
    mod_headers = login_headers(client, "mod@test.et")
    admin_headers = login_headers(client, "admin@test.et")
    k07_headers = login_headers(client, "k07@test.et")

    # 1. Resident cannot publish official Kebele announcement (BR-006)
    res_official = client.post(
        "/api/v1/posts",
        json={
            "category": "GENERAL",
            "title": "Fake Official Notice",
            "body": "Trying to impersonate Kebele admin.",
            "is_official": True,
        },
        headers=res1_headers,
    )
    assert res_official.status_code == 403

    # 2. Admin can publish official announcement
    adm_official = client.post(
        "/api/v1/posts",
        json={
            "category": "UTILITIES_INFRASTRUCTURE",
            "title": "Kebele 14 Official Water Schedule",
            "body": "Water will flow from 06:00 to 16:00 today.",
            "is_official": True,
        },
        headers=admin_headers,
    )
    assert adm_official.status_code == 201
    assert adm_official.json()["is_official"] is True

    # 3. Kebele 07 resident cannot see Kebele 14 posts or access Kebele 14 explicitly
    k07_feed = client.get("/api/v1/posts", headers=k07_headers)
    assert k07_feed.status_code == 200
    assert k07_feed.json()["total"] == 0

    cross_access = client.get(f"/api/v1/posts?neighborhood_id={seeded_world['k14'].id}", headers=k07_headers)
    assert cross_access.status_code == 403

    # 4. Resident cannot access moderation console or admin membership list
    assert client.get("/api/v1/moderation/reports", headers=res1_headers).status_code == 403
    assert client.get("/api/v1/admin/memberships", headers=res1_headers).status_code == 403

    # 5. Resident cannot publish coordinator-level Edir notice
    assert (
        client.post(
            "/api/v1/coordination",
            json={
                "category": "EDIR",
                "title": "Unauthorized Edir",
                "description": "Testing coordinator guard.",
                "organizer_name": "Resident",
                "venue_area": "Square",
            },
            headers=res1_headers,
        ).status_code
        == 403
    )

    # 6. Coordinator CAN publish cultural notice, but CANNOT approve memberships
    ok_coord = client.post(
        "/api/v1/coordination",
        json={
            "category": "EDIR",
            "title": "Selam Edir Meeting",
            "description": "Non-financial coordination gathering.",
            "organizer_name": "Tesfaye",
            "venue_area": "Edir Hall",
        },
        headers=coord_headers,
    )
    assert ok_coord.status_code == 201
    assert client.get("/api/v1/admin/memberships", headers=coord_headers).status_code == 403
    assert client.get("/api/v1/moderation/reports", headers=mod_headers).status_code == 200
