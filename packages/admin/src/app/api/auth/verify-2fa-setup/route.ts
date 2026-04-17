import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';

import { createServerClient, createServiceClient } from '@/lib/supabase/server';
import { generateTotpSecret, totpUri, verifyTotp } from '@/lib/auth/totp';
import { encryptSecret, decryptSecret } from '@/lib/auth/crypto';
import { generateBackupCodes, hashBackupCode } from '@/lib/auth/backup-codes';
import { writeAuditLog } from '@/lib/auth/audit';

export const runtime = 'nodejs';

// ── Helpers ──────────────────────────────────────────────────────────────────

function errJson(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}

/**
 * Same-origin check for state-changing requests. Absent Origin is allowed
 * (non-browser callers, tests). Present Origin must match Host.
 */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  const host = req.headers.get('host');
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// ── GET ───────────────────────────────────────────────────────────────────────
// Issue or re-expose the TOTP secret so the UI can render a QR code.

export async function GET() {
  // 1. Require session
  const cookieStore = cookies();
  const ssr = createServerClient(cookieStore);
  const {
    data: { user },
  } = await ssr.auth.getUser();
  if (!user) {
    return errJson('unauthenticated', 'No active session', 401);
  }

  // 2. Load admin row via service client (migration 0006 dropped admins_self_read)
  const svc = createServiceClient();
  const { data: admin, error: adminErr } = await svc
    .from('admins')
    .select('id, email, totp_secret')
    .eq('id', user.id)
    .single();

  if (adminErr || !admin) {
    return errJson('not_found', 'Admin record not found', 404);
  }

  // 3. Decrypt existing secret or generate + store a new one
  let secret: string;
  if (admin.totp_secret) {
    secret = decryptSecret(admin.totp_secret);
  } else {
    secret = generateTotpSecret();
    const { error: updateErr } = await svc
      .from('admins')
      .update({ totp_secret: encryptSecret(secret) })
      .eq('id', admin.id);
    if (updateErr) {
      return errJson('internal', 'Failed to persist TOTP secret', 500);
    }
  }

  // 4. Return secret + otpauth URI
  return NextResponse.json({ secret, otpauthUri: totpUri(secret, admin.email) });
}

// ── POST ──────────────────────────────────────────────────────────────────────
// Verify the first TOTP code, mint backup codes, mark admin as 2FA-verified.

const bodySchema = z.object({
  token: z.string().regex(/^\d{6}$/),
});

export async function POST(req: Request) {
  // 1. Same-origin check (state-changing — apply before touching anything)
  if (!sameOrigin(req)) {
    return errJson('forbidden', 'Cross-origin request rejected', 403);
  }

  // 2. Validate body
  let body: z.infer<typeof bodySchema>;
  try {
    const raw = await req.json();
    body = bodySchema.parse(raw);
  } catch {
    return errJson('bad_request', 'token must be a 6-digit string', 400);
  }

  const { token } = body;

  // 3. Require session
  const cookieStore = cookies();
  const ssr = createServerClient(cookieStore);
  const {
    data: { user },
  } = await ssr.auth.getUser();
  if (!user) {
    return errJson('unauthenticated', 'No active session', 401);
  }

  // 4. Load admin row (project totp_verified_at so we can reject double-setup)
  const svc = createServiceClient();
  const { data: admin, error: adminErr } = await svc
    .from('admins')
    .select('id, email, totp_secret, totp_verified_at')
    .eq('id', user.id)
    .single();

  if (adminErr || !admin) {
    return errJson('not_found', 'Admin record not found', 404);
  }

  // 5. Guard: GET must have been called first
  if (!admin.totp_secret) {
    return errJson('bad_state', 'TOTP secret not set — call GET first', 400);
  }

  // 6. Guard: admin is already 2FA-verified. Re-running setup would silently
  //    mint fresh backup codes (invalidating / flooding the old set) and
  //    re-stamp totp_verified_at. Force them through the normal login flow.
  if (admin.totp_verified_at) {
    return errJson('already_verified', '2FA is already set up', 409);
  }

  // 7. Decrypt + verify token
  const secret = decryptSecret(admin.totp_secret);
  if (!verifyTotp(secret, token)) {
    return errJson('invalid_token', 'TOTP verification failed', 400);
  }

  // 8. Wipe any leftover backup_codes rows before inserting (idempotent retry).
  //    Without this, a retry after a partial failure leaves 16 live codes.
  const { error: wipeErr } = await svc
    .from('backup_codes')
    .delete()
    .eq('admin_id', admin.id);
  if (wipeErr) {
    return errJson('internal', 'Failed to clear stale backup codes', 500);
  }

  // 9. Generate 8 backup codes and hash each
  const plainCodes = generateBackupCodes(8);
  const hashed = await Promise.all(plainCodes.map(hashBackupCode));
  const backupRows = hashed.map((code_hash) => ({ admin_id: admin.id, code_hash }));

  const { error: backupErr } = await svc.from('backup_codes').insert(backupRows);
  if (backupErr) {
    return errJson('internal', 'Failed to persist backup codes', 500);
  }

  // 10. Mark 2FA as verified. If this fails, the admin is left with backup
  //     codes but `totp_verified_at` null. A retry will pass the
  //     already_verified guard (totp_verified_at still null), hit the wipe
  //     step (cleans the orphan codes), and re-run cleanly. Idempotent.
  const { error: updateErr } = await svc
    .from('admins')
    .update({ totp_verified_at: new Date().toISOString() })
    .eq('id', admin.id);

  if (updateErr) {
    return errJson('internal', 'Failed to mark 2FA as verified', 500);
  }

  // 11. Audit — metadata must NOT contain token or backup codes
  await writeAuditLog({
    actorId: admin.id,
    action: '2fa.setup',
    metadata: {},
    ip: req.headers.get('x-forwarded-for'),
    userAgent: req.headers.get('user-agent'),
  });

  // 12. Respond with plain backup codes (shown once)
  return NextResponse.json({ backupCodes: plainCodes });
}
