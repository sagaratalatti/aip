import { createClient } from '@supabase/supabase-js';

/**
 * Supabase service-role client for E2E fixture setup/teardown. Uses the
 * SUPABASE_SERVICE_ROLE_KEY so we can bypass RLS to wipe admin-scoped tables
 * and delete auth users.
 */
function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      'Supabase env not set — export NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY',
    );
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

/**
 * Wipe all admin-scoped state so the bootstrap invite can be consumed fresh.
 *
 * Deletes audit rows, backup codes, invite codes, admin rows, and the
 * underlying auth users. `.not('col', 'is', null)` is used instead of a
 * synthetic-UUID neq filter so this works for tables whose PK is TEXT
 * (e.g. `invite_codes.code`).
 *
 * WARNING: destructive. Only run against a local/throwaway Supabase — do NOT
 * point this at a production project.
 */
export async function seedBootstrapState() {
  const svc = serviceClient();

  // Order: dependent tables first so FK cascades don't surprise us.
  await svc.from('audit_log').delete().not('id', 'is', null);
  await svc.from('backup_codes').delete().not('id', 'is', null);
  await svc.from('invite_codes').delete().not('code', 'is', null);

  // Delete the auth users; `admins.id` has ON DELETE CASCADE from auth.users,
  // so the admins rows go with them.
  const { data: admins } = await svc.from('admins').select('id');
  for (const a of admins ?? []) {
    await svc.auth.admin.deleteUser(a.id);
  }

  // Defensive: catch any orphan admins rows the cascade missed.
  await svc.from('admins').delete().not('id', 'is', null);
}

export function bootstrapCode(): string {
  const c = process.env.BOOTSTRAP_INVITE_CODE;
  if (!c) throw new Error('BOOTSTRAP_INVITE_CODE not set');
  return c;
}
