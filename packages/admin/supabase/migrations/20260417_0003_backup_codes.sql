create table if not exists public.backup_codes (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.admins(id) on delete cascade,
  code_hash text not null,
  used_at timestamptz
);

create index backup_codes_admin_idx on public.backup_codes(admin_id) where used_at is null;
