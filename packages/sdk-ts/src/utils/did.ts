const DID_PATTERN = /^did:(ethr|key):.+$/;

export function isValidDID(did: string): boolean {
  return DID_PATTERN.test(did);
}

export function validateDID(did: string): void {
  if (!isValidDID(did)) {
    throw new Error(`Invalid DID format: ${did}. Expected did:ethr:* or did:key:*`);
  }
}

export function parseDID(did: string): { method: string; identifier: string } {
  const parts = did.split(':');
  if (parts.length < 3) throw new Error(`Invalid DID: ${did}`);
  return {
    method: parts[1],
    identifier: parts.slice(2).join(':'),
  };
}
