import { TOTP, Secret } from 'otpauth';

function issuer(): string {
  return process.env.NEXT_PUBLIC_TOTP_ISSUER ?? 'AIP Admin';
}

export function generateTotpSecret(): string {
  return new Secret({ size: 20 }).base32;
}

export function totpUri(secretBase32: string, label: string): string {
  const totp = new TOTP({
    issuer: issuer(),
    label,
    secret: Secret.fromBase32(secretBase32),
    digits: 6,
    period: 30,
  });
  return totp.toString();
}

/**
 * Verify a TOTP code against a secret.
 *
 * **Replay defense is the caller's responsibility.** With `window: 1` a code
 * is valid for up to ±30s (90s total). Callers that accept a code MUST track
 * the last-used step per admin and reject any step ≤ that value — otherwise
 * a leaked code can be reused within the window. See Tasks 8/9 verify routes.
 */
export function verifyTotp(secretBase32: string, token: string): boolean {
  const totp = new TOTP({ secret: Secret.fromBase32(secretBase32), digits: 6, period: 30 });
  const delta = totp.validate({ token, window: 1 });
  return delta !== null;
}

/**
 * Verify a TOTP code and return the absolute step number that matched, or
 * null on failure. Callers persist the step and reject any future code whose
 * step is ≤ the stored value — this blocks reuse of a leaked code inside the
 * ±30s window.
 *
 * **Return type is `number`, not `bigint`.** This relies on supabase-js
 * converting the Postgres `bigint` column to a JS `number` (the default
 * behaviour). If the project ever enables supabase-js bigint mode, update
 * this function's return type and the comparison in the verify-2fa route.
 */
export function verifyTotpStep(secretBase32: string, token: string): number | null {
  const totp = new TOTP({ secret: Secret.fromBase32(secretBase32), digits: 6, period: 30 });
  const delta = totp.validate({ token, window: 1 });
  if (delta === null) return null;
  const currentStep = Math.floor(Date.now() / 1000 / 30);
  return currentStep + delta;
}
