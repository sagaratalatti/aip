const FINGERPRINT_RE = /^0x[a-fA-F0-9]{64}$/;

export function isValidFingerprint(value: string): boolean {
  return FINGERPRINT_RE.test(value);
}

export function assertFingerprint(value: string): asserts value is `0x${string}` {
  if (!isValidFingerprint(value)) {
    throw new Error(`Invalid fingerprint: expected 0x-prefixed 64-char hex, got "${value}"`);
  }
}
