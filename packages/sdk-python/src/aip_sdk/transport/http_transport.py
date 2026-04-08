"""Async HTTP transport layer using httpx."""

from __future__ import annotations

from typing import Any

import httpx

from ..errors.exceptions import AIPError, AIPErrorCode, NetworkError


class HttpTransport:
    """Handles HTTP communication with the AIP API server."""

    def __init__(self, base_url: str, api_key: str, timeout: float = 30.0):
        self._base_url = base_url.rstrip("/")
        self._api_key = api_key
        self._timeout = timeout
        self._client = httpx.AsyncClient(
            base_url=self._base_url,
            timeout=timeout,
            headers={
                "X-API-Key": api_key,
                "Accept": "application/json",
            },
        )

    async def get(self, path: str, params: dict[str, str] | None = None) -> Any:
        """Send an HTTP GET request."""
        return await self._request("GET", path, params=params)

    async def post(self, path: str, json: dict[str, Any] | None = None) -> Any:
        """Send an HTTP POST request."""
        return await self._request("POST", path, json=json)

    async def _request(self, method: str, path: str, **kwargs: Any) -> Any:
        try:
            response = await self._client.request(method, path, **kwargs)
            if response.status_code >= 400:
                error_body: dict[str, Any] = {}
                content_type = response.headers.get("content-type", "")
                if content_type.startswith("application/json"):
                    error_body = response.json()
                error_data = error_body.get("error", {})
                code_str = error_data.get("code", "INTERNAL_ERROR")
                try:
                    code = AIPErrorCode(code_str)
                except ValueError:
                    code = AIPErrorCode.INTERNAL_ERROR
                raise AIPError(
                    code=code,
                    message=error_data.get("message", f"HTTP {response.status_code}"),
                )
            return response.json()
        except AIPError:
            raise
        except Exception as exc:
            raise NetworkError(f"Request failed: {path}", cause=exc) from exc

    async def close(self) -> None:
        """Close the underlying HTTP client."""
        await self._client.aclose()
