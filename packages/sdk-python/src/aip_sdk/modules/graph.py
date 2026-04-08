"""Trust-graph queries."""

from __future__ import annotations

from ..cache.local_cache import LocalCache
from ..transport.http_transport import HttpTransport
from ..types.models import GraphData

GRAPH_CACHE_TTL = 120_000  # 2 minutes (ms)


class GraphModule:
    def __init__(self, http: HttpTransport, cache: LocalCache) -> None:
        self._http = http
        self._cache = cache

    async def get_connections(
        self, fingerprint: str, depth: int = 1,
    ) -> GraphData:
        cache_key = f"graph:{fingerprint}:{depth}"
        cached = self._cache.get(cache_key)
        if cached is not None:
            return GraphData.model_validate(cached)

        data = await self._http.get(
            f"/v1/graph/{fingerprint}/connections",
            {"depth": str(depth)},
        )
        self._cache.set(cache_key, data, GRAPH_CACHE_TTL)
        return GraphData.model_validate(data)
