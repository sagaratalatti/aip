"""MPC signing and transaction submission."""

from __future__ import annotations

from typing import Any

from ..transport.http_transport import HttpTransport
from ..types.models import SendTransactionParams, TxReceipt


class SigningModule:
    def __init__(self, http: HttpTransport) -> None:
        self._http = http

    async def sign_message(
        self, fingerprint: str, message: str,
    ) -> dict[str, str]:
        """Sign *message* using the agent's MPC key. Returns ``{"signature": "0x..."}``."""
        return await self._http.post(f"/v1/agents/{fingerprint}/sign", {
            "message": message,
        })

    async def send_transaction(self, params: SendTransactionParams) -> TxReceipt:
        """Submit a transaction through the agent's TBA."""
        data = await self._http.post(f"/v1/agents/{params.fingerprint}/sign", {
            "type": "transaction",
            "to": params.to,
            "value": params.value or "0",
            "data": params.data or "0x",
        })
        return TxReceipt.model_validate(data)
