/// Pattern matching valid DIDs: did:ethr:* or did:key:*
final _didPattern = RegExp(r'^did:(ethr|key):.+$');

/// Check if a DID string is valid.
bool isValidDID(String did) {
  return _didPattern.hasMatch(did);
}

/// Validate a DID string, throwing if invalid.
void validateDID(String did) {
  if (!isValidDID(did)) {
    throw ArgumentError(
      'Invalid DID format: $did. Expected did:ethr:* or did:key:*',
    );
  }
}

/// Parse a DID into its method and identifier components.
({String method, String identifier}) parseDID(String did) {
  final parts = did.split(':');
  if (parts.length < 3) {
    throw ArgumentError('Invalid DID: $did');
  }
  return (
    method: parts[1],
    identifier: parts.sublist(2).join(':'),
  );
}
