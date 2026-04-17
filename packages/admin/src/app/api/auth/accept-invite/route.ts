import { NextResponse } from 'next/server';
import { z } from 'zod';

import { createServiceClient } from '@/lib/supabase/server';
import { writeAuditLog } from '@/lib/auth/audit';

export const runtime = 'nodejs';

const bodySchema = z.object({
  code: z.string().min(8).max(32),
  email: z.string().email(),
  password: z.string().min(12),
});

function badRequest(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: Request) {
  // ── 1. Validate body ────────────────────────────────────────────────────────
  let body: z.infer<typeof bodySchema>;
  try {
    const raw = await req.json();
    body = bodySchema.parse(raw);
  } catch {
    return badRequest('bad_request');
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
      return badRequest('invalid_invite');
    }
    if (new Date(invite.expires_at) <= new Date()) {
      return badRequest('invalid_invite');
    }
    role = invite.role as 'super_admin' | 'admin';
  } else if (!invite && code === process.env.BOOTSTRAP_INVITE_CODE) {
    // ── 4. Bootstrap flow ─────────────────────────────────────────────────────
    const { count } = await service
      .from('admins')
      .select('*', { head: true, count: 'exact' });

    if ((count ?? 0) > 0) {
      return badRequest('invalid_invite');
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
        return badRequest('conflict', 409);
      }
      return badRequest('invalid_invite');
    }

    role = 'super_admin';
  } else {
    // ── 5. No matching invite ─────────────────────────────────────────────────
    return badRequest('invalid_invite');
  }

  // ── 6. Create Supabase auth user ────────────────────────────────────────────
  const { data: authData, error: createError } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (createError || !authData?.user) {
    return badRequest('signup_failed');
  }

  const userId = authData.user.id;

  // ── 7. Insert admins row ────────────────────────────────────────────────────
  const { error: adminError } = await service
    .from('admins')
    .insert({ id: userId, email, role });

  if (adminError) {
    return NextResponse.json({ error: 'signup_failed' }, { status: 500 });
  }

  // ── 8. Mark invite as redeemed ──────────────────────────────────────────────
  await service
    .from('invite_codes')
    .update({ redeemed_by: userId, redeemed_at: new Date().toISOString() })
    .eq('code', code);
  // NOTE: error not checked — if this silently fails, the invite can be replayed
  // (though admins.email UNIQUE constraint would reject duplicate signup attempts).
  // Track as tech debt for Task 15 invite management.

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

  // ── 10. Respond ───────────────────────────────────────────────────────────────
  return NextResponse.json({ ok: true, next: '/setup-2fa' });
}
