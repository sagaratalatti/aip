"""Agent registration and lookup."""

from __future__ import annotations

from ..cache.local_cache import LocalCache
from ..transport.http_transport import HttpTransport
from ..types.models import AgentDetails, CreateAgentInput, PaginatedResult
from ..utils.did import validate_did
from ..utils.fingerprint import (
    compute_identity_hash,
    compute_model_config_hash,
    compute_soul_hash,
)

AGENT_CACHE_TTL = 60_000  # 60 seconds (ms)


class AgentModule:
    def __init__(self, http: HttpTransport, cache: LocalCache) -> None:
        self._http = http
        self._cache = cache

    async def create_agent(self, input: CreateAgentInput) -> AgentDetails:
        validate_did(input.owner_did)

        # Pre-compute hashes for local validation
        compute_soul_hash(input.soul_md)
        compute_identity_hash(input.identity_md)
        compute_model_config_hash(
            input.model_config_data.model_dump(by_alias=True)
        )

        result = await self._http.post("/v1/agents", {
            "soulMd": input.soul_md,
            "identityMd": input.identity_md,
            "modelConfig": input.model_config_data.model_dump(by_alias=True),
            "ownerDID": input.owner_did,
            "name": input.name,
            "description": input.description,
        })

        agent = AgentDetails.model_validate(result)
        self._cache.set(f"agent:{agent.fingerprint}", result, AGENT_CACHE_TTL)
        return agent

    async def get_agent(self, fingerprint: str) -> AgentDetails:
        cached = self._cache.get(f"agent:{fingerprint}")
        if cached is not None:
            return AgentDetails.model_validate(cached)

        data = await self._http.get(f"/v1/agents/{fingerprint}")
        self._cache.set(f"agent:{fingerprint}", data, AGENT_CACHE_TTL)
        return AgentDetails.model_validate(data)

    async def get_agents_by_owner(
        self,
        owner_did: str,
        offset: int = 0,
        limit: int = 20,
    ) -> PaginatedResult:
        data = await self._http.get("/v1/agents", {
            "ownerDID": owner_did,
            "offset": str(offset),
            "limit": str(limit),
        })
        return PaginatedResult.model_validate(data)
