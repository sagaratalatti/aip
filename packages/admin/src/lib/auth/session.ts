import 'server-only';

import { cookies } from 'next/headers';
import { createServerClient } from '@/lib/supabase/server';

export type AdminSession = {
  userId: string;
  email: string;
  role: 'super_admin' | 'admin';
  totpVerifiedAt: string | null;
  pendingTotp: boolean;
};

export async function getCurrentAdmin(): Promise<AdminSession | null> {
  const cookieStore = cookies();
  const supabase = createServerClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: admin } = await supabase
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
  if (!s) throw new Error('unauthenticated');
  if (s.role !== 'super_admin') throw new Error('forbidden');
  return s;
}
