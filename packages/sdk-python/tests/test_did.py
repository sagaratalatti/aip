"""Tests for DID validation utilities."""

import pytest

from aip_sdk.utils.did import is_valid_did, parse_did, validate_did


class TestIsValidDID:
    def test_valid_ethr_did(self):
        assert is_valid_did("did:ethr:0x1234567890abcdef") is True

    def test_valid_key_did(self):
        assert is_valid_did("did:key:z6MkpTHR8VNs2xC7K") is True

    def test_invalid_method(self):
        assert is_valid_did("did:web:example.com") is False

    def test_missing_identifier(self):
        assert is_valid_did("did:ethr:") is False

    def test_not_a_did(self):
        assert is_valid_did("not-a-did") is False

    def test_empty_string(self):
        assert is_valid_did("") is False


class TestValidateDID:
    def test_valid_did_does_not_raise(self):
        validate_did("did:ethr:0xabc123")

    def test_invalid_did_raises_value_error(self):
        with pytest.raises(ValueError, match="Invalid DID format"):
            validate_did("invalid")


class TestParseDID:
    def test_parse_ethr(self):
        result = parse_did("did:ethr:0xabc123")
        assert result == {"method": "ethr", "identifier": "0xabc123"}

    def test_parse_key(self):
        result = parse_did("did:key:z6MkpTHR")
        assert result == {"method": "key", "identifier": "z6MkpTHR"}

    def test_parse_with_colon_in_identifier(self):
        result = parse_did("did:ethr:mainnet:0xabc")
        assert result == {"method": "ethr", "identifier": "mainnet:0xabc"}

    def test_parse_invalid_raises(self):
        with pytest.raises(ValueError, match="Invalid DID"):
            parse_did("nocolons")
