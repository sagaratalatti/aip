import { describe, it, expect } from 'vitest';
import { encryptSecret, decryptSecret } from '@/lib/auth/crypto';
import { generateTotpSecret, verifyTotp, totpUri } from '@/lib/auth/totp';
import { generateBackupCodes, hashBackupCode, matchBackupCode } from '@/lib/auth/backup-codes';
import { TOTP, Secret } from 'otpauth';

describe('auth.crypto', () => {
  it('encrypts and decrypts a secret round-trip', () => {
    const secret = 'JBSWY3DPEHPK3PXP';
    const cipher = encryptSecret(secret);
    expect(cipher).not.toContain(secret);
    const plain = decryptSecret(cipher);
    expect(plain).toBe(secret);
  });

  it('rejects tampered ciphertext', () => {
    const cipher = encryptSecret('secret');
    const tampered = cipher.slice(0, -4) + 'zzzz';
    expect(() => decryptSecret(tampered)).toThrow();
  });
});

describe('auth.totp', () => {
  it('generates a valid base32 secret', () => {
    const s = generateTotpSecret();
    expect(s.length).toBeGreaterThanOrEqual(16);
    expect(/^[A-Z2-7]+$/.test(s)).toBe(true);
  });

  it('verifies its own code', () => {
    const secret = generateTotpSecret();
    const uri = totpUri(secret, 'test@example.com');
    expect(uri).toMatch(/^otpauth:\/\/totp\//);
    // Use otpauth to generate current code for self-verification
    const totp = new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30 });
    const code = totp.generate();
    expect(verifyTotp(secret, code)).toBe(true);
  });

  it('rejects a wrong code', () => {
    const secret = generateTotpSecret();
    expect(verifyTotp(secret, '000000')).toBe(false);
  });
});

describe('auth.backup-codes', () => {
  it('generates 8 distinct 8-char codes', () => {
    const codes = generateBackupCodes();
    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
    codes.forEach((c) => expect(c).toMatch(/^[A-Z0-9]{8}$/));
  });

  it('hash is not equal to plain code', async () => {
    const hash = await hashBackupCode('ABCDEFGH');
    expect(hash).not.toBe('ABCDEFGH');
    expect(await matchBackupCode('ABCDEFGH', hash)).toBe(true);
    expect(await matchBackupCode('WRONGGGG', hash)).toBe(false);
  });
});
