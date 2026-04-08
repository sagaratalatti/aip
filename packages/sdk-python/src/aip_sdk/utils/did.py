"""DID (Decentralized Identifier) validation utilities."""

from __future__ import annotations

import re

DID_PATTERN = re.compile(r"^did:(ethr|key):.+$")


def is_valid_did(did: str) -> bool:
    """Return True if *did* matches the expected format."""
    return bool(DID_PATTERN.match(did))


def validate_did(did: str) -> None:
    """Raise ``ValueError`` if *did* is not a valid DID."""
    if not is_valid_did(did):
        raise ValueError(
            f"Invalid DID format: {did}. Expected did:ethr:* or did:key:*"
        )


def parse_did(did: str) -> dict[str, str]:
    """Parse a DID string into its method and identifier components."""
    parts = did.split(":", 2)
    if len(parts) < 3:
        raise ValueError(f"Invalid DID: {did}")
    return {"method": parts[1], "identifier": parts[2]}
