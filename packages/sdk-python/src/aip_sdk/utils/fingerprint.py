"""Keccak-256 hashing utilities for agent fingerprinting."""

from __future__ import annotations

import json
import re

from eth_hash.auto import keccak


def normalize_whitespace(content: str) -> str:
    """Collapse all whitespace sequences to a single space and strip."""
    content = content.replace("\r\n", "\n")
    content = re.sub(r"\s+", " ", content)
    return content.strip()


def compute_soul_hash(soul_md: str) -> str:
    """Compute keccak256 of normalised soul markdown."""
    normalized = normalize_whitespace(soul_md)
    return "0x" + keccak(normalized.encode()).hex()


def compute_identity_hash(identity_md: str) -> str:
    """Compute keccak256 of normalised identity markdown."""
    normalized = normalize_whitespace(identity_md)
    return "0x" + keccak(normalized.encode()).hex()


def compute_model_config_hash(config: dict) -> str:
    """Compute keccak256 of deterministically-serialised model config."""
    sorted_json = json.dumps(config, sort_keys=True)
    return "0x" + keccak(sorted_json.encode()).hex()
