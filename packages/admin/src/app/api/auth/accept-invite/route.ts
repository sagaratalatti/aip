import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';

import { createServerClient, createServiceClient } from '@/lib/supabase/server';
import { writeAuditLog } from '@/lib/auth/audit';

export const runtime = 'nodejs';

const roleEnum = z.enum(['super_admin', 'admin']);

const bodySchema = z.object({
  code: z
    .string()
    .trim()
    .min(8)
    .max(32),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email(),
  password: z.string().min(12),
});

function errJson(code: string, message: string, status = 400) {
  return NextResponse.json({ error: { code, message } }, { status });
}

/**
 * Same-origin check for state-changing requests. We accept absent Origin
 * (non-browser callers, tests) but reject a present Origin whose host does
 * not match the request host. This blocks cross-site form POSTs without
 * adding a full CSRF token flow; upgrade to tokens in Task 15.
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

export async function POST(req: Request) {
  if (!sameOrigin(req)) {
    return errJson('forbidden', 'cross-origin request rejected', 403);
  }

  // ── 1. Validate body ────────────────────────────────────────────────────────
  let body: z.infer<typeof bodySchema>;
  try {
    const raw = await req.json();
    body = bodySchema.parse(raw);
  } catch {
    return errJson('bad_request', 'invalid body', 400);
  }

  const { code, email, password } = body;
  const service = createServiceClient();

  // ── 2. Look up invite_codes by code ─────────────────────────────────────────
  const { data: invite, error: inviteError } = await service
    .from('invite_codes')
    .select()
    .eq('code', code)
    .single();

  let role: 'super_admin' | 'admin';

  if (invite && !inviteError) {
    // ── 3. Validate found invite ──────────────────────────────────────────────
    if (invite.redeemed_at !== null) {
      return errJson('invalid_invite', 'invite code is invalid or expired', 400);
    }
    if (new Date(invite.expires_at) <= new Date()) {
      return errJson('invalid_invite', 'invite code is invalid or expired', 400);
    }
    const parsed = roleEnum.safeParse(invite.role);
    if (!parsed.success) {
      return errJson('invalid_invite', 'invite code is invalid or expired', 400);
    }
    role = parsed.data;
  } else if (!invite && code === process.env.BOOTSTRAP_INVITE_CODE) {
    // ── 4. Bootstrap flow ─────────────────────────────────────────────────────
    // Race note: the count+insert is not serializable. If a legit invite is
    // redeemed concurrently with a bootstrap attempt, the bootstrap may proceed
    // with count=0 and insert a second super_admin. The risk is bounded by
    // (a) bootstrap only matters in empty-DB deployments where there are no
    // legit invites yet, and (b) the invite_codes PK catches same-code races
    // below. Move to a Postgres RPC if stronger guarantees are needed.
    const { count } = await service
      .from('admins')
      .select('*', { head: true, count: 'exact' });

    if ((count ?? 0) > 0) {
      return errJson('invalid_invite', 'invite code is invalid or expired', 400);
    }

    // Synthesize an invite_codes row
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 3600_000).toISOString();
    const { error: insertError } = await service.from('invite_codes').insert({
      code,
      role: 'super_admin',
      expires_at: expiresAt,
      created_by: null,
    });

    if (insertError) {
      // PK conflict means concurrent bootstrap attempt
      if (insertError.code === '23505') {
        return errJson('conflict', 'concurrent bootstrap attempt', 409);
      }
      return errJson('invalid_invite', 'invite code is invalid or expired', 400);
    }

    role = 'super_admin';
  } else {
    // ── 5. No matching invite ─────────────────────────────────────────────────
    return errJson('invalid_invite', 'invite code is invalid or expired', 400);
  }

  // ── 6. Create Supabase auth user ────────────────────────────────────────────
  const { data: authData, error: createError } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (createError || !authData?.user) {
    return errJson('signup_failed', 'account creation failed', 400);
  }

  const userId = authData.user.id;

  // ── 7. Insert admins row ────────────────────────────────────────────────────
  const { error: adminError } = await service
    .from('admins')
    .insert({ id: userId, email, role });

  if (adminError) {
    // Roll back the auth user so the caller can retry without being locked
    // out by duplicate-email on the next createUser.
    await service.auth.admin.deleteUser(userId);
    return errJson('signup_failed', 'account provisioning failed', 500);
  }

  // ── 8. Mark invite as redeemed (CAS) ────────────────────────────────────────
  // CAS guard: `.is('redeemed_at', null)` makes the UPDATE no-op if a
  // concurrent request already redeemed this invite. `.select('code')` lets
  // us detect the race by checking returned rows length. Without this guard,
  // two concurrent POSTs with the same code both pass the step-3 read-check
  // and both succeed here, creating two admin accounts for one invite.
  const { data: redeemed, error: redeemError } = await service
    .from('invite_codes')
    .update({ redeemed_by: userId, redeemed_at: new Date().toISOString() })
    .eq('code', code)
    .is('redeemed_at', null)
    .select('code');

  if (redeemError) {
    await service.auth.admin.deleteUser(userId);
    return errJson('signup_failed', 'account provisioning failed', 500);
  }

  if (!redeemed || redeemed.length === 0) {
    // Another request redeemed this invite between our read-check and write.
    // Roll back auth user; the admins row will cascade via the FK.
    await service.auth.admin.deleteUser(userId);
    return errJson('race_lost', 'invite already redeemed', 409);
  }

  // ── 9. Audit log ─────────────────────────────────────────────────────────────
  const ip = req.headers.get('x-forwarded-for');
  const userAgent = req.headers.get('user-agent');

  await writeAuditLog({
    actorId: userId,
    action: 'invite.redeemed',
    metadata: { email, role },
    ip,
    userAgent,
  });

  // ── 10. Auto-sign-in so the redirect to /setup-2fa carries a session ─────────
  // Without this, the SSR auth cookies aren't set and /setup-2fa's first
  // verify-2fa-setup call 401s with "No active session".
  try {
    const cookieStore = cookies();
    const auth = createServerClient({
      getAll: () => cookieStore.getAll(),
      set: (name, value, options) => cookieStore.set({ name, value, ...options }),
    });
    const { error: signInError } = await auth.auth.signInWithPassword({ email, password });
    if (signInError) {
      return NextResponse.json({ ok: true, next: '/login' });
    }
  } catch {
    return NextResponse.json({ ok: true, next: '/login' });
  }

  return NextResponse.json({ ok: true, next: '/setup-2fa' });
}
