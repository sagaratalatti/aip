alter table public.admins enable row level security;
alter table public.invite_codes enable row level security;
alter table public.backup_codes enable row level security;
alter table public.audit_log enable row level security;

-- admins: own row readable; super_admin can read all non-secret fields
create policy admins_self_read on public.admins
  for select using (auth.uid() = id);

create policy admins_super_read on public.admins
  for select using (
    exists (select 1 from public.admins a where a.id = auth.uid() and a.role = 'super_admin')
  );

-- invite_codes: super_admin read + insert; redemption via service role only
create policy invites_super_read on public.invite_codes
  for select using (
    exists (select 1 from public.admins a where a.id = auth.uid() and a.role = 'super_admin')
  );

create policy invites_super_insert on public.invite_codes
  for insert with check (
    exists (select 1 from public.admins a where a.id = auth.uid() and a.role = 'super_admin')
  );

-- backup_codes: service role only (no client policies = denied)

-- audit_log: super_admin read-only
create policy audit_super_read on public.audit_log
  for select using (
    exists (select 1 from public.admins a where a.id = auth.uid() and a.role = 'super_admin')
  );
