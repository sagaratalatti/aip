"""Main AIPClient -- the public entry point for the SDK."""

from __future__ import annotations

from typing import Any, Awaitable, Callable

from .cache.local_cache import LocalCache
from .modules.agent import AgentModule
from .modules.auth import AuthModule
from .modules.graph import GraphModule
from .modules.lifecycle import LifecycleModule
from .modules.reputation import ReputationModule
from .modules.signing import SigningModule
from .transport.http_transport import HttpTransport
from .types.models import (
    AgentDetails,
    AuthenticateParams,
    AuthSession,
    CreateAgentInput,
    GraphData,
    PaginatedResult,
    ReputationScore,
    SendTransactionParams,
    SIWAChallenge,
    SIWAVerification,
    TxReceipt,
)


class AIPClient:
    """Async client for the Agent Identity Protocol.

    Usage::

        async with AIPClient(api_key="...") as client:
            agent = await client.create_agent(input)
    """

    def __init__(
        self,
        api_key: str,
        api_url: str = "http://localhost:3001",
        network: str = "testnet",
    ) -> None:
        self._http = HttpTransport(api_url, api_key)
        self._cache = LocalCache()
        self._agent = AgentModule(self._http, self._cache)
        self._auth = AuthModule(self._http)
        self._reputation = ReputationModule(self._http, self._cache)
        self._signing = SigningModule(self._http)
        self._graph = GraphModule(self._http, self._cache)
        self._lifecycle = LifecycleModule(self._http, self._cache)

    # ── Agent Operations ──

    async def create_agent(self, input: CreateAgentInput) -> AgentDetails:
        """Register a new agent identity on-chain."""
        return await self._agent.create_agent(input)

    async def get_agent(self, fingerprint: str) -> AgentDetails:
        """Fetch agent details by fingerprint."""
        return await self._agent.get_agent(fingerprint)

    async def get_agents_by_owner(
        self,
        owner_did: str,
        offset: int = 0,
        limit: int = 20,
    ) -> PaginatedResult:
        """List agents owned by a DID."""
        return await self._agent.get_agents_by_owner(owner_did, offset, limit)

    # ── Authentication (SIWA) ──

    async def authenticate(
        self,
        params: AuthenticateParams,
        signer: Callable[[str], Awaitable[str]],
    ) -> AuthSession:
        """Full SIWA authentication flow: challenge -> sign -> verify."""
        return await self._auth.authenticate(params, signer)

    async def get_challenge(
        self, params: AuthenticateParams,
    ) -> dict[str, Any]:
        """Request a SIWA challenge."""
        return await self._auth.get_challenge(params)

    async def verify_authentication(
        self,
        message: str,
        signature: str,
        nonce: str,
    ) -> SIWAVerification:
        """Verify a signed SIWA challenge."""
        return await self._auth.verify(message, signature, nonce)

    # ── Reputation ──

    async def get_reputation(self, fingerprint: str) -> ReputationScore:
        """Get the reputation score for an agent."""
        return await self._reputation.get_reputation(fingerprint)

    # ── Signing ──

    async def sign_message(
        self, fingerprint: str, message: str,
    ) -> dict[str, str]:
        """Sign a message using the agent's MPC key."""
        return await self._signing.sign_message(fingerprint, message)

    async def send_transaction(self, params: SendTransactionParams) -> TxReceipt:
        """Send a transaction through the agent's TBA."""
        return await self._signing.send_transaction(params)

    # ── Graph ──

    async def get_graph(
        self, fingerprint: str, depth: int = 1,
    ) -> GraphData:
        """Query the trust graph around an agent."""
        return await self._graph.get_connections(fingerprint, depth)

    # ── Lifecycle ──

    async def get_state(self, fingerprint: str) -> int:
        """Get the lifecycle state of an agent."""
        return await self._lifecycle.get_state(fingerprint)

    # ── Cache Management ──

    def clear_cache(self) -> None:
        """Clear all cached data."""
        self._cache.clear()

    # ── Context Manager ──

    async def close(self) -> None:
        """Close the underlying HTTP client."""
        await self._http.close()

    async def __aenter__(self) -> "AIPClient":
        return self

    async def __aexit__(self, *args: Any) -> None:
        await self.close()
