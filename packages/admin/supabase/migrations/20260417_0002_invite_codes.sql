create table if not exists public.invite_codes (
  code text primary key,
  role text not null check (role in ('super_admin', 'admin')),
  created_by uuid references public.admins(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  redeemed_by uuid references public.admins(id) on delete set null,
  redeemed_at timestamptz,
  check (redeemed_at is null or redeemed_by is not null)
);

create index invite_codes_expires_idx on public.invite_codes(expires_at) where redeemed_at is null;
