-- 0006: hardening — drop totp_secret self-read, make policies idempotent, add backup_codes.created_at
--
-- Security/ops intent:
--   All INSERT/UPDATE/DELETE operations on admin-identity tables MUST use the
--   Supabase service-role key. RLS denies client-role writes by design.
--     - admins:        updates (last_login_at, totp_verified_at, totp_secret) via service role
--                      reads go through a server route that projects safe columns
--     - invite_codes:  redemption (redeemed_by, redeemed_at) via service role
--     - backup_codes:  all reads and writes via service role (no client policies)
--     - audit_log:     append-only via service role; no UPDATE/DELETE policy

-- Drop admins_self_read: it exposed totp_secret to the row owner via RLS.
-- No client-facing use case reads admins directly; the dashboard goes through
-- service-role handlers that project only safe columns.
drop policy if exists admins_self_read on public.admins;

-- Make remaining policies idempotent so migration replays don't fail.
drop policy if exists admins_super_read on public.admins;
create policy admins_super_read on public.admins
  for select using (
    exists (select 1 from public.admins a where a.id = auth.uid() and a.role = 'super_admin')
  );

drop policy if exists invites_super_read on public.invite_codes;
create policy invites_super_read on public.invite_codes
  for select using (
    exists (select 1 from public.admins a where a.id = auth.uid() and a.role = 'super_admin')
  );

drop policy if exists invites_super_insert on public.invite_codes;
create policy invites_super_insert on public.invite_codes
  for insert with check (
    exists (select 1 from public.admins a where a.id = auth.uid() and a.role = 'super_admin')
  );

drop policy if exists audit_super_read on public.audit_log;
create policy audit_super_read on public.audit_log
  for select using (
    exists (select 1 from public.admins a where a.id = auth.uid() and a.role = 'super_admin')
  );

-- Add created_at to backup_codes for debuggability without joining audit_log.
alter table public.backup_codes
  add column if not exists created_at timestamptz not null default now();
