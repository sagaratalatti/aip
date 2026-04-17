import { NextResponse } from 'next/server';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';

import { createServiceClient } from '@/lib/supabase/server';
import {
  requireSuperAdmin,
  UnauthenticatedError,
  ForbiddenError,
} from '@/lib/auth/session';
import { writeAuditLog } from '@/lib/auth/audit';

export const runtime = 'nodejs';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function generateCode(): string {
  const bytes = randomBytes(16);
  let s = '';
  for (let i = 0; i < 16; i++) s += BASE32[bytes[i] % 32];
  return s;
}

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
    .from('invite_codes')
    .select('code, role, created_at, expires_at, redeemed_at, redeemed_by')
    .order('created_at', { ascending: false });

  if (error) {
    return errJson('db_error', 'list failed', 500);
  }
  return NextResponse.json({ rows: data ?? [] });
}

const bodySchema = z.object({ role: z.enum(['super_admin', 'admin']) });

export async function POST(req: Request) {
  if (!sameOrigin(req)) {
    return errJson('forbidden', 'Cross-origin request rejected', 403);
  }

  const gate = await gateSuper();
  if ('_err' in gate) return gate._err;
  const admin = gate;

  let body: z.infer<typeof bodySchema>;
  try {
    const raw = await req.json();
    body = bodySchema.parse(raw);
  } catch {
    return errJson('bad_request', 'invalid body', 400);
  }

  const code = generateCode();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const service = createServiceClient();
  const { error } = await service.from('invite_codes').insert({
    code,
    role: body.role,
    created_by: admin.userId,
    expires_at: expiresAt,
  });
  if (error) {
    return errJson('db_error', 'insert failed', 500);
  }

  await writeAuditLog({
    actorId: admin.userId,
    action: 'invite.created',
    metadata: { codeSuffix: code.slice(-4), role: body.role },
    ip: req.headers.get('x-forwarded-for'),
    userAgent: req.headers.get('user-agent'),
  });

  return NextResponse.json({ code, role: body.role, expiresAt });
}
