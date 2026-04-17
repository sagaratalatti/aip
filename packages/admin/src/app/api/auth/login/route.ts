import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';

import { createServerClient } from '@/lib/supabase/server';
import { writeAuditLog } from '@/lib/auth/audit';

export const runtime = 'nodejs';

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

const bodySchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

// ── POST ──────────────────────────────────────────────────────────────────────
// Server-side login. Replaces the previous browser-direct call to
// supabase.auth.signInWithPassword so bad-password attempts can be audited
// server-side. Also creates a hook point for future rate limiting (deferred).

export async function POST(req: Request) {
  if (!sameOrigin(req)) {
    return errJson('forbidden', 'origin mismatch', 403);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errJson('bad_request', 'invalid body', 400);
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return errJson('bad_request', 'invalid body', 400);
  }

  const { email, password } = parsed.data;

  const cookieStore = cookies();
  const supabase = createServerClient(cookieStore);
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error || !data?.user) {
    await writeAuditLog({
      actorId: null,
      action: 'login.failure',
      metadata: { reason: 'bad_password', email },
      ip: req.headers.get('x-forwarded-for'),
      userAgent: req.headers.get('user-agent'),
    });
    return errJson('invalid_credentials', 'email or password incorrect', 401);
  }

  // Set the pending_totp gate cookie server-side so middleware routes the user
  // to /verify-2fa. The 2FA verify route clears this cookie on success.
  cookieStore.set('pending_totp', '1', {
    maxAge: 10 * 60,
    sameSite: 'lax',
    path: '/',
  });

  return NextResponse.json({ ok: true });
}
