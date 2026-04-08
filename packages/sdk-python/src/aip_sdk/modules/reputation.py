"""Reputation score queries."""

from __future__ import annotations

from ..cache.local_cache import LocalCache
from ..transport.http_transport import HttpTransport
from ..types.models import ReputationScore

REPUTATION_CACHE_TTL = 30_000  # 30 seconds (ms)


class ReputationModule:
    def __init__(self, http: HttpTransport, cache: LocalCache) -> None:
        self._http = http
        self._cache = cache

    async def get_reputation(self, fingerprint: str) -> ReputationScore:
        cached = self._cache.get(f"reputation:{fingerprint}")
        if cached is not None:
            return ReputationScore.model_validate(cached)

        data = await self._http.get(f"/v1/agents/{fingerprint}/reputation")
        self._cache.set(f"reputation:{fingerprint}", data, REPUTATION_CACHE_TTL)
        return ReputationScore.model_validate(data)
