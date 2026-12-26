from datetime import datetime, timedelta, timezone
from tests.conftest import login_headers


def test_feed_crud_comments_reactions_search_and_events(client, seeded_world):
    res1_headers = login_headers(client, "res1@test.et")
    res2_headers = login_headers(client, "res2@test.et")

    # Create 2 posts
    p1 = client.post(
        "/api/v1/posts",
        json={"category": "COMMUNITY_ACTIVITIES", "title": "Saturday Cleanup", "body": "Bring gloves at 8am."},
        headers=res1_headers,
    )
    assert p1.status_code == 201
    p1_id = p1.json()["id"]

    p2 = client.post(
        "/api/v1/posts",
        json={"category": "UTILITIES_INFRASTRUCTURE", "title": "Water Pressure Back", "body": "Water is flowing on Block 2."},
        headers=res2_headers,
    )
    assert p2.status_code == 201
    p2_id = p2.json()["id"]

    # Non-owner edit rejected
    assert client.patch(f"/api/v1/posts/{p1_id}", json={"title": "Hacked"}, headers=res2_headers).status_code == 403
    # Owner edit succeeds
    assert client.patch(f"/api/v1/posts/{p1_id}", json={"title": "Saturday Cleanup Updated"}, headers=res1_headers).status_code == 200

    # Comment + reaction (prevent duplicate reactions via toggle)
    c1 = client.post(f"/api/v1/posts/{p1_id}/comments", json={"body": "I will join!"}, headers=res2_headers)
    assert c1.status_code == 201
    r1 = client.put(f"/api/v1/posts/{p1_id}/reactions", json={"reaction_type": "HELPFUL"}, headers=res2_headers)
    assert r1.json()["reacted"] is True and r1.json()["reaction_count"] == 1
    # Second tap toggles off instead of duplicating
    r2 = client.put(f"/api/v1/posts/{p1_id}/reactions", json={"reaction_type": "HELPFUL"}, headers=res2_headers)
    assert r2.json()["reacted"] is False and r2.json()["reaction_count"] == 0
    # React again so p1 has higher engagement for hot sort
    client.put(f"/api/v1/posts/{p1_id}/reactions", json={"reaction_type": "HELPFUL"}, headers=res2_headers)

    recent = client.get("/api/v1/posts?sort=recent", headers=res1_headers).json()["items"]
    assert recent[0]["id"] == p2_id
    hot = client.get("/api/v1/posts?sort=hot", headers=res1_headers).json()["items"]
    assert hot[0]["id"] == p1_id

    # Unified search
    search = client.get("/api/v1/search?q=Cleanup", headers=res1_headers)
    assert search.status_code == 200
    assert len(search.json()["posts"]) == 1

    # AI grounded query
    ai_res = client.post("/api/v1/ai/ask", json={"query": "Is there water today?"}, headers=res1_headers)
    assert ai_res.status_code == 200
    assert len(ai_res.json()["citations"]) >= 1

    # Delete own post
    assert client.delete(f"/api/v1/posts/{p2_id}", headers=res2_headers).status_code == 200
    assert client.get(f"/api/v1/posts/{p2_id}", headers=res1_headers).status_code == 404

    # Events & RSVP deduplication
    now = datetime.now(timezone.utc)
    ev = client.post(
        "/api/v1/events",
        json={
            "category": "CLEANUP",
            "title": "Park Planting",
            "description": "Planting trees at Tana Park.",
            "venue_name": "Tana Park",
            "start_at": (now + timedelta(days=2)).isoformat(),
            "end_at": (now + timedelta(days=2, hours=3)).isoformat(),
        },
        headers=res1_headers,
    )
    assert ev.status_code == 201
    ev_id = ev.json()["id"]

    rsvp1 = client.put(f"/api/v1/events/{ev_id}/rsvp", json={"rsvp_status": "GOING"}, headers=res2_headers)
    assert rsvp1.json()["going_count"] == 1
    # Update existing RSVP rather than duplicating
    rsvp2 = client.put(f"/api/v1/events/{ev_id}/rsvp", json={"rsvp_status": "INTERESTED"}, headers=res2_headers)
    assert rsvp2.json()["going_count"] == 0
    assert rsvp2.json()["interested_count"] == 1
    # Cancel event
    assert client.patch(f"/api/v1/events/{ev_id}", json={"status": "CANCELED"}, headers=res1_headers).status_code == 200
