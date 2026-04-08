"""Agent lifecycle state queries."""

from __future__ import annotations

from ..cache.local_cache import LocalCache
from ..transport.http_transport import HttpTransport

STATE_CACHE_TTL = 10_000  # 10 seconds (ms)


class LifecycleModule:
    def __init__(self, http: HttpTransport, cache: LocalCache) -> None:
        self._http = http
        self._cache = cache

    async def get_state(self, fingerprint: str) -> int:
        cached = self._cache.get(f"state:{fingerprint}")
        if cached is not None:
            return int(cached)

        data = await self._http.get(f"/v1/agents/{fingerprint}")
        state = data["state"]
        self._cache.set(f"state:{fingerprint}", state, STATE_CACHE_TTL)
        return int(state)
