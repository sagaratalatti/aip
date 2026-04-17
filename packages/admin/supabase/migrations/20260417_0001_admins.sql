create table if not exists public.admins (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  role text not null check (role in ('super_admin', 'admin')),
  totp_secret text,
  totp_verified_at timestamptz,
  created_at timestamptz not null default now(),
  last_login_at timestamptz
);

create index admins_role_idx on public.admins(role);
