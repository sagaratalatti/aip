const DID_ETHR_RE = /^did:ethr:0x[a-fA-F0-9]{40}$/;
const DID_KEY_RE = /^did:key:z[a-zA-Z0-9]+$/;

export function isValidDID(did: string): boolean {
  return DID_ETHR_RE.test(did) || DID_KEY_RE.test(did);
}

export function assertDID(did: string): void {
  if (!isValidDID(did)) {
    throw new Error(`Invalid DID: expected did:ethr:0x... or did:key:z..., got "${did}"`);
  }
}
