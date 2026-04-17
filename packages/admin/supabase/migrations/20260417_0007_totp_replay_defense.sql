-- Track the last TOTP step number accepted per admin so we can reject
-- replays within the ±30s validation window. See src/lib/auth/totp.ts.
alter table public.admins
  add column if not exists last_totp_step bigint;
