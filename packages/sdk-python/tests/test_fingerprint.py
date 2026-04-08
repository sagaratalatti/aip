"""Tests for fingerprint / hash utilities."""

from aip_sdk.utils.fingerprint import (
    compute_identity_hash,
    compute_model_config_hash,
    compute_soul_hash,
    normalize_whitespace,
)


class TestNormalizeWhitespace:
    def test_collapses_spaces(self):
        assert normalize_whitespace("hello   world") == "hello world"

    def test_strips_edges(self):
        assert normalize_whitespace("  hello  ") == "hello"

    def test_normalizes_crlf(self):
        assert normalize_whitespace("a\r\nb") == "a b"

    def test_tabs_and_newlines(self):
        assert normalize_whitespace("a\t\n\n  b") == "a b"


class TestComputeSoulHash:
    def test_returns_hex_string(self):
        h = compute_soul_hash("You are a helpful assistant.")
        assert h.startswith("0x")
        assert len(h) == 66  # 0x + 64 hex chars

    def test_deterministic(self):
        a = compute_soul_hash("test content")
        b = compute_soul_hash("test content")
        assert a == b

    def test_whitespace_invariant(self):
        a = compute_soul_hash("hello   world")
        b = compute_soul_hash("hello world")
        assert a == b

    def test_different_content_different_hash(self):
        a = compute_soul_hash("content a")
        b = compute_soul_hash("content b")
        assert a != b


class TestComputeIdentityHash:
    def test_returns_hex_string(self):
        h = compute_identity_hash("# Identity\nname: bot")
        assert h.startswith("0x")
        assert len(h) == 66

    def test_deterministic(self):
        a = compute_identity_hash("identity content")
        b = compute_identity_hash("identity content")
        assert a == b


class TestComputeModelConfigHash:
    def test_returns_hex_string(self):
        config = {
            "modelName": "gpt-4",
            "modelVersion": "1.0",
            "provider": "openai",
            "capabilities": ["chat"],
        }
        h = compute_model_config_hash(config)
        assert h.startswith("0x")
        assert len(h) == 66

    def test_key_order_invariant(self):
        a = compute_model_config_hash({"b": 2, "a": 1})
        b = compute_model_config_hash({"a": 1, "b": 2})
        assert a == b

    def test_different_config_different_hash(self):
        a = compute_model_config_hash({"model": "a"})
        b = compute_model_config_hash({"model": "b"})
        assert a != b
