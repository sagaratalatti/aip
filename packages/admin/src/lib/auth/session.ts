import 'server-only';

import { cookies } from 'next/headers';
import { createServerClient, createServiceClient } from '@/lib/supabase/server';

export type AdminSession = {
  userId: string;
  email: string;
  role: 'super_admin' | 'admin';
  totpVerifiedAt: string | null;
  pendingTotp: boolean;
};

export class UnauthenticatedError extends Error {
  constructor() {
    super('unauthenticated');
    this.name = 'UnauthenticatedError';
  }
}

export class ForbiddenError extends Error {
  constructor() {
    super('forbidden');
    this.name = 'ForbiddenError';
  }
}

export async function getCurrentAdmin(): Promise<AdminSession | null> {
  const cookieStore = cookies();
  const ssr = createServerClient(cookieStore);
  const { data: { user } } = await ssr.auth.getUser();
  if (!user) return null;

  // Migration 0006 dropped admins_self_read; anon-role reads return nothing.
  // Project only safe columns via service-role so the admins row is reachable
  // without exposing totp_secret.
  const svc = createServiceClient();
  const { data: admin } = await svc
    .from('admins')
    .select('id, email, role, totp_verified_at')
    .eq('id', user.id)
    .single();
  if (!admin) return null;

  return {
    userId: admin.id,
    email: admin.email,
    role: admin.role as 'super_admin' | 'admin',
    totpVerifiedAt: admin.totp_verified_at,
    pendingTotp: cookieStore.get('pending_totp')?.value === '1',
  };
}

export async function requireSuperAdmin(): Promise<AdminSession> {
  const s = await getCurrentAdmin();
  if (!s) throw new UnauthenticatedError();
  if (!s.totpVerifiedAt || s.pendingTotp) throw new UnauthenticatedError();
  if (s.role !== 'super_admin') throw new ForbiddenError();
  return s;
}
