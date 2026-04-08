"""Tests for AIPClient instantiation and basic behaviour."""

import pytest

from aip_sdk import AIPClient
from aip_sdk.cache.local_cache import LocalCache


class TestAIPClientInit:
    def test_creates_with_defaults(self):
        client = AIPClient(api_key="test-key")
        assert client is not None

    def test_creates_with_custom_url(self):
        client = AIPClient(api_key="key", api_url="https://api.example.com")
        assert client._http._base_url == "https://api.example.com"

    def test_creates_with_network(self):
        client = AIPClient(api_key="key", network="mainnet")
        assert client is not None

    def test_clear_cache(self):
        client = AIPClient(api_key="key")
        # Populate cache via internal API
        client._cache.set("test", "value", 60_000)
        assert client._cache.get("test") == "value"
        client.clear_cache()
        assert client._cache.get("test") is None


class TestLocalCache:
    def test_set_and_get(self):
        cache = LocalCache()
        cache.set("key", "value", 60_000)
        assert cache.get("key") == "value"

    def test_expired_entry_returns_none(self):
        cache = LocalCache()
        cache.set("key", "value", 0)  # 0ms TTL -> already expired
        assert cache.get("key") is None

    def test_delete(self):
        cache = LocalCache()
        cache.set("key", "value", 60_000)
        cache.delete("key")
        assert cache.get("key") is None

    def test_clear(self):
        cache = LocalCache()
        cache.set("a", 1, 60_000)
        cache.set("b", 2, 60_000)
        cache.clear()
        assert cache.get("a") is None
        assert cache.get("b") is None

    def test_invalidate_pattern(self):
        cache = LocalCache()
        cache.set("agent:0x1", "a", 60_000)
        cache.set("agent:0x2", "b", 60_000)
        cache.set("reputation:0x1", "c", 60_000)
        cache.invalidate_pattern("agent:*")
        assert cache.get("agent:0x1") is None
        assert cache.get("agent:0x2") is None
        assert cache.get("reputation:0x1") == "c"
