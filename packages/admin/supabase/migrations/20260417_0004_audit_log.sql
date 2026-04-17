create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.admins(id) on delete set null,
  action text not null check (action in (
    'invite.created',
    'invite.redeemed',
    'login.success',
    'login.failure',
    '2fa.setup',
    '2fa.verified',
    'backup_code.used',
    'admin.role_changed',
    'admin.removed'
  )),
  target_id uuid,
  ip inet,
  user_agent text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index audit_log_actor_idx on public.audit_log(actor_id, created_at desc);
create index audit_log_action_idx on public.audit_log(action, created_at desc);
