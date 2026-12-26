from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from fastapi import HTTPException, status


class SlidingWindowRateLimiter:
    """Thread-safe-enough in-process sliding window limiter for auth and safety spam defense."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[datetime]] = defaultdict(deque)

    def check(self, key: str, limit: int, window_seconds: int, error_message: str) -> None:
        now = datetime.now(timezone.utc)
        cutoff = now - timedelta(seconds=window_seconds)
        bucket = self._hits[key]
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=error_message,
            )
        bucket.append(now)

    def reset(self, key: str | None = None) -> None:
        if key is None:
            self._hits.clear()
        else:
            self._hits.pop(key, None)


rate_limiter = SlidingWindowRateLimiter()
