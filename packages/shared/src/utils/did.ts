/**
 * Device Identity → DID conversion utilities.
 *
 * Converts an Ed25519 public key (as used by OpenClaw device-identity)
 * into a did:key DID using the Multicodec ed25519-pub prefix (0xed01).
 *
 * Also supports extracting an Ethereum address from did:ethr DIDs.
 */

const ED25519_MULTICODEC_PREFIX = new Uint8Array([0xed, 0x01]);

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64Decode(b64: string): Uint8Array {
  const cleaned = b64.replace(/=/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i += 4) {
    const a = B64_CHARS.indexOf(cleaned[i]);
    const b = B64_CHARS.indexOf(cleaned[i + 1] || 'A');
    const c = B64_CHARS.indexOf(cleaned[i + 2] || 'A');
    const d = B64_CHARS.indexOf(cleaned[i + 3] || 'A');
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    bytes.push((n >> 16) & 0xff);
    if (i + 2 < cleaned.length) bytes.push((n >> 8) & 0xff);
    if (i + 3 < cleaned.length) bytes.push(n & 0xff);
  }
  return new Uint8Array(bytes);
}

// Base58btc alphabet (used by did:key encoding)
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function base58btcEncode(bytes: Uint8Array): string {
  const digits = [0];
  for (const byte of bytes) {
    let carry = byte;
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  // leading zeros
  for (const byte of bytes) {
    if (byte !== 0) break;
    digits.push(0);
  }
  return digits
    .reverse()
    .map((d) => BASE58_ALPHABET[d])
    .join('');
}

/**
 * Convert a raw Ed25519 public key (32 bytes) to a did:key DID.
 *
 * @param publicKeyBytes - Raw 32-byte Ed25519 public key
 * @returns did:key:z6Mk... string
 */
export function ed25519PublicKeyToDIDKey(publicKeyBytes: Uint8Array): string {
  if (publicKeyBytes.length !== 32) {
    throw new Error(`Expected 32-byte Ed25519 public key, got ${publicKeyBytes.length} bytes`);
  }

  // Prepend multicodec prefix: 0xed01 + 32 bytes of public key
  const multicodecKey = new Uint8Array(ED25519_MULTICODEC_PREFIX.length + publicKeyBytes.length);
  multicodecKey.set(ED25519_MULTICODEC_PREFIX);
  multicodecKey.set(publicKeyBytes, ED25519_MULTICODEC_PREFIX.length);

  // Encode as base58btc with 'z' multibase prefix
  return `did:key:z${base58btcEncode(multicodecKey)}`;
}

/**
 * Convert a PEM-encoded Ed25519 public key (SPKI format) to a did:key DID.
 * This is the format used by OpenClaw's device-identity.ts.
 *
 * @param publicKeyPem - SPKI PEM string (-----BEGIN PUBLIC KEY-----)
 * @returns did:key:z6Mk... string
 */
export function pemToDIDKey(publicKeyPem: string): string {
  // Strip PEM headers and decode base64
  const b64 = publicKeyPem
    .replace(/-----BEGIN PUBLIC KEY-----/, '')
    .replace(/-----END PUBLIC KEY-----/, '')
    .replace(/\s/g, '');

  const der = base64Decode(b64);

  // Ed25519 SPKI DER structure is 44 bytes: 12-byte header + 32-byte key
  // The raw public key starts at offset 12
  if (der.length !== 44) {
    throw new Error(`Unexpected SPKI DER length: ${der.length} (expected 44 for Ed25519)`);
  }

  const rawPublicKey = der.slice(12); // 32 bytes
  return ed25519PublicKeyToDIDKey(rawPublicKey);
}

/**
 * Extract the Ethereum address from a did:ethr DID.
 *
 * @param did - did:ethr:0x... string
 * @returns 0x-prefixed address or null if not a did:ethr
 */
export function didEthrToAddress(did: string): `0x${string}` | null {
  const match = did.match(/^did:ethr:(0x[a-fA-F0-9]{40})$/);
  return match ? (match[1] as `0x${string}`) : null;
}

/**
 * Derive a DID from a deviceId (SHA256 hex of Ed25519 public key).
 * This creates a did:key-style identifier using the deviceId as a fingerprint.
 * Note: This is NOT a proper did:key (which requires the raw public key).
 * Use pemToDIDKey() when the full public key is available.
 *
 * @param deviceId - SHA256 hex string of the Ed25519 public key
 * @returns did:device:{deviceId} string
 */
export function deviceIdToDID(deviceId: string): string {
  return `did:device:${deviceId}`;
}
