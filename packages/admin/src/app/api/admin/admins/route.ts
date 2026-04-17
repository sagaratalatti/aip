import { NextResponse } from 'next/server';

import { createServiceClient } from '@/lib/supabase/server';
import {
  requireSuperAdmin,
  UnauthenticatedError,
  ForbiddenError,
} from '@/lib/auth/session';
import { writeAuditLog } from '@/lib/auth/audit';

export const runtime = 'nodejs';

function errJson(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}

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

async function gateSuper() {
  try {
    return await requireSuperAdmin();
  } catch (e) {
    if (e instanceof UnauthenticatedError) return { _err: errJson('unauthorized', 'not authorized', 401) };
    if (e instanceof ForbiddenError) return { _err: errJson('forbidden', 'super_admin only', 403) };
    throw e;
  }
}

export async function GET() {
  const gate = await gateSuper();
  if ('_err' in gate) return gate._err;

  const service = createServiceClient();
  const { data, error } = await service
    .from('admins')
    .select('id, email, role, created_at, last_login_at')
    .order('created_at', { ascending: false });

  if (error) {
    return errJson('db_error', 'list failed', 500);
  }
  return NextResponse.json({ rows: data ?? [] });
}

export async function DELETE(req: Request) {
  // CSRF: same-origin guard BEFORE session lookup.
  if (!sameOrigin(req)) {
    return errJson('forbidden', 'origin mismatch', 403);
  }

  const gate = await gateSuper();
  if ('_err' in gate) return gate._err;
  const admin = gate;

  const id = new URL(req.url).searchParams.get('id');
  if (!id) {
    return errJson('bad_request', 'id required', 400);
  }
  if (id === admin.userId) {
    return errJson('bad_request', 'cannot remove self', 400);
  }

  const service = createServiceClient();

  // Deleting the auth user cascades into the admins row via the
  // `admins.id references auth.users(id) on delete cascade` FK declared in
  // migration 20260417_0001_admins.sql. If this fails we bail without
  // touching the admins row so we don't compound partial state.
  const { error: authErr } = await service.auth.admin.deleteUser(id);
  if (authErr) {
    return errJson('db_error', 'delete failed', 500);
  }

  // Defensive cleanup in case Supabase auth.admin.deleteUser bypasses the
  // cascade (the auth user is already gone, so a lingering admin row would be
  // orphaned). Ignore errors — the auth user is the source of truth.
  await service.from('admins').delete().eq('id', id);

  await writeAuditLog({
    actorId: admin.userId,
    action: 'admin.removed',
    targetId: id,
    ip: req.headers.get('x-forwarded-for'),
    userAgent: req.headers.get('user-agent'),
  });

  return NextResponse.json({ ok: true });
}
