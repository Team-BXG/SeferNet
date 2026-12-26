import statistics
import time
from tests.conftest import login_headers


def _percentile_95(samples_ms: list[float]) -> float:
    ordered = sorted(samples_ms)
    idx = max(0, min(len(ordered) - 1, int(len(ordered) * 0.95) - 1))
    return ordered[idx]


def test_read_write_latency_targets(client, seeded_world):
    headers = login_headers(client, "res1@test.et")

    # Seed 25 posts + listings so reads exercise realistic pagination
    write_times_ms: list[float] = []
    for i in range(25):
        t0 = time.perf_counter()
        resp = client.post(
            "/api/v1/posts",
            json={
                "category": "GENERAL",
                "title": f"Neighborhood Update #{i}",
                "body": f"Operational update number {i} for Kebele 14 latency benchmark.",
            },
            headers=headers,
        )
        assert resp.status_code == 201
        write_times_ms.append((time.perf_counter() - t0) * 1000.0)

    read_times_ms: list[float] = []
    for _ in range(30):
        t0 = time.perf_counter()
        r1 = client.get("/api/v1/posts?sort=recent&page=1&page_size=20", headers=headers)
        r2 = client.get("/api/v1/search?q=Neighborhood", headers=headers)
        r3 = client.get("/api/v1/marketplace", headers=headers)
        assert r1.status_code == 200 and r2.status_code == 200 and r3.status_code == 200
        read_times_ms.append(((time.perf_counter() - t0) * 1000.0) / 3.0)

    read_p95 = _percentile_95(read_times_ms)
    write_p95 = _percentile_95(write_times_ms)
    print(
        f"\n[Benchmark] Read avg={statistics.mean(read_times_ms):.1f}ms p95={read_p95:.1f}ms | "
        f"Write avg={statistics.mean(write_times_ms):.1f}ms p95={write_p95:.1f}ms"
    )
    assert read_p95 < 500.0
    assert write_p95 < 400.0
