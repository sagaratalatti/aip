import { TOTP, Secret } from 'otpauth';

export function generateTotpSecret(): string {
  return new Secret({ size: 20 }).base32;
}

export function totpUri(secretBase32: string, label: string): string {
  const totp = new TOTP({
    issuer: 'AIP Admin',
    label,
    secret: Secret.fromBase32(secretBase32),
    digits: 6,
    period: 30,
  });
  return totp.toString();
}

export function verifyTotp(secretBase32: string, token: string): boolean {
  const totp = new TOTP({ secret: Secret.fromBase32(secretBase32), digits: 6, period: 30 });
  const delta = totp.validate({ token, window: 1 });
  return delta !== null;
}
