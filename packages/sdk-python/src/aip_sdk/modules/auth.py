"""SIWA (Sign-In With Agent) authentication."""

from __future__ import annotations

from datetime import datetime, timezone, timedelta
from typing import Any, Awaitable, Callable

from ..errors.exceptions import AuthenticationError
from ..transport.http_transport import HttpTransport
from ..types.models import AuthSession, AuthenticateParams, SIWAChallenge, SIWAVerification


class AuthModule:
    def __init__(self, http: HttpTransport) -> None:
        self._http = http

    async def get_challenge(
        self, params: AuthenticateParams,
    ) -> dict[str, Any]:
        """Request a SIWA challenge. Returns ``{"challenge": SIWAChallenge, "message": str}``."""
        data = await self._http.post("/v1/auth/siwa/challenge", {
            "domain": params.domain,
            "agentDID": params.agent_did,
            "capabilities": params.capabilities,
        })
        return {
            "challenge": SIWAChallenge.model_validate(data["challenge"]),
            "message": data["message"],
        }

    async def verify(
        self,
        message: str,
        signature: str,
        nonce: str,
    ) -> SIWAVerification:
        """Verify a signed SIWA message."""
        data = await self._http.post("/v1/auth/siwa/verify", {
            "message": message,
            "signature": signature,
            "nonce": nonce,
        })
        return SIWAVerification.model_validate(data)

    async def authenticate(
        self,
        params: AuthenticateParams,
        signer: Callable[[str], Awaitable[str]],
    ) -> AuthSession:
        """Full SIWA authentication flow: get challenge, sign, verify."""
        challenge_result = await self.get_challenge(params)
        challenge: SIWAChallenge = challenge_result["challenge"]
        message: str = challenge_result["message"]

        signature = await signer(message)

        verification = await self.verify(message, signature, challenge.nonce)
        if not verification.valid:
            raise AuthenticationError("SIWA authentication failed")

        expires_at = (
            datetime.now(timezone.utc) + timedelta(hours=1)
        ).isoformat()

        return AuthSession(
            session_id=getattr(verification, "session_id", "") or "",
            agent_did=verification.agent_did,
            capabilities=verification.capabilities,
            expires_at=expires_at,
        )
