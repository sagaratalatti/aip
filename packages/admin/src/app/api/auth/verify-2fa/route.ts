import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';

import { createServerClient, createServiceClient } from '@/lib/supabase/server';
import { verifyTotpStep } from '@/lib/auth/totp';
import { decryptSecret } from '@/lib/auth/crypto';
import { matchBackupCode } from '@/lib/auth/backup-codes';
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

// ── Body schema ───────────────────────────────────────────────────────────────

const bodySchema = z
  .object({
    token: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
    backupCode: z
      .string()
      .regex(/^[A-Z0-9]{8}$/)
      .optional(),
  })
  .refine((d) => d.token || d.backupCode, 'token or backupCode required');

// ── POST ──────────────────────────────────────────────────────────────────────

export async function POST(req: Request) {
  // 1. Same-origin CSRF guard — before body parse (D5)
  if (!sameOrigin(req)) {
    return errJson('forbidden', 'Cross-origin request rejected', 403);
  }

  // 2. Validate body (D6: wrapped in try/catch)
  let body: z.infer<typeof bodySchema>;
  try {
    const raw = await req.json();
    body = bodySchema.parse(raw);
  } catch {
    return errJson('bad_request', 'token or backupCode required', 400);
  }

  // 3. Require session (D4: use SupabaseCookieStore duck-type pattern)
  const cookieStore = cookies();
  const ssr = createServerClient(cookieStore);
  const {
    data: { user },
  } = await ssr.auth.getUser();
  if (!user) {
    return errJson('unauthorized', 'No active session', 401);
  }

  const ip = req.headers.get('x-forwarded-for');
  const ua = req.headers.get('user-agent');

  // 4. Load admin row — project last_totp_step for replay defense (D3)
  const svc = createServiceClient();
  const { data: admin } = await svc
    .from('admins')
    .select('id, totp_secret, totp_verified_at, last_totp_step')
    .eq('id', user.id)
    .single();

  if (!admin || !admin.totp_secret) {
    return errJson('bad_state', 'No 2FA configured', 400);
  }

  // 5. Verify TOTP or backup code
  if (body.token) {
    // TOTP path: use verifyTotpStep to get the matched step (D2, D3)
    const secret = decryptSecret(admin.totp_secret);
    const step = verifyTotpStep(secret, body.token);

    if (step === null) {
      await writeAuditLog({
        actorId: admin.id,
        action: 'login.failure',
        ip,
        userAgent: ua,
        metadata: { reason: 'bad_totp' },
      });
      return errJson('invalid_token', 'wrong code', 400);
    }

    // D3: Replay defense — reject if step <= last accepted step
    if (admin.last_totp_step !== null && step <= admin.last_totp_step) {
      await writeAuditLog({
        actorId: admin.id,
        action: 'login.failure',
        ip,
        userAgent: ua,
        metadata: { reason: 'totp_replay' },
      });
      return errJson('invalid_token', 'wrong code', 400);
    }

    // D3: Persist step BEFORE issuing success response — CAS to prevent
    // concurrent requests from bypassing replay defense (Fix 2).
    const { data: stepUpdate, error: stepErr } = await svc
      .from('admins')
      .update({ last_totp_step: step })
      .eq('id', admin.id)
      .or(`last_totp_step.is.null,last_totp_step.lt.${step}`)
      .select('id');

    if (stepErr) {
      return errJson('internal', 'Failed to persist TOTP step', 500);
    }
    if (!stepUpdate || stepUpdate.length === 0) {
      // Lost the race — another concurrent request persisted an equal-or-higher step.
      await writeAuditLog({
        actorId: admin.id,
        action: 'login.failure',
        ip,
        userAgent: ua,
        metadata: { reason: 'totp_replay' },
      });
      return errJson('invalid_token', 'wrong code', 400);
    }
  } else if (body.backupCode) {
    // Backup code path
    const { data: codes } = await svc
      .from('backup_codes')
      .select('id, code_hash')
      .eq('admin_id', admin.id)
      .is('used_at', null);

    let matchedId: string | null = null;
    for (const row of codes ?? []) {
      if (await matchBackupCode(body.backupCode, row.code_hash)) {
        matchedId = row.id;
        break;
      }
    }

    if (!matchedId) {
      await writeAuditLog({
        actorId: admin.id,
        action: 'login.failure',
        ip,
        userAgent: ua,
        metadata: { reason: 'bad_backup' },
      });
      return errJson('invalid_token', 'wrong code', 400);
    }

    // Mark backup code as used — CAS: only update if still unused (Fix 1).
    const { data: updated, error: useErr } = await svc
      .from('backup_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('id', matchedId)
      .is('used_at', null)
      .select('id');

    if (useErr) {
      return errJson('internal', 'Failed to consume backup code', 500);
    }
    if (!updated || updated.length === 0) {
      // Lost the race — another request consumed this code first.
      await writeAuditLog({
        actorId: admin.id,
        action: 'login.failure',
        ip,
        userAgent: ua,
        metadata: { reason: 'bad_backup' },
      });
      return errJson('invalid_token', 'wrong code', 400);
    }
    await writeAuditLog({
      actorId: admin.id,
      action: 'backup_code.used',
      ip,
      userAgent: ua,
    });
  }

  // 6. Clear pending_totp cookie (server-side — D9: don't double-clear on client)
  cookieStore.set('pending_totp', '', { path: '/', maxAge: 0 });

  // 7. Update last_login_at
  await svc.from('admins').update({ last_login_at: new Date().toISOString() }).eq('id', admin.id);

  // 8. Audit success
  await writeAuditLog({
    actorId: admin.id,
    action: 'login.success',
    ip,
    userAgent: ua,
  });

  return NextResponse.json({ ok: true, next: '/' });
}
