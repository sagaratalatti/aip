# Admin Dashboard — Design Spec

**Date:** 2026-04-17
**Owner:** Sagar Atalatti
**Status:** Approved for implementation planning

## 1. Purpose & Scope

Build an internal admin dashboard for the AIP protocol with two deliverables in v1:

1. **Admin shell** — a standalone, invite-only, 2FA-protected web app that future admin tooling plugs into.
2. **Analytics & monitoring module** — a Protocol Overview landing page and an Agents table for operational lookups.

Out of scope for v1: endorsements feed, oracle commit log, system health dashboard, on-chain write actions (oracle submits, governance txs), super-admin 2FA reset, viewer role.

## 2. Architecture

### 2.1 Placement

A new package: `packages/admin`. Standalone Next.js 14 App Router application, separate bundle and deploy from the public `packages/explorer`. Runs on port `3001` in dev.

Rationale: admin surfaces must not share a bundle, attack surface, or environment variables with the public explorer.

### 2.2 Stack

- Next.js 14 (App Router) + TypeScript — matches monorepo conventions.
- Tailwind CSS + shadcn/ui, installed into `packages/admin/src/components/ui`.
- Supabase (`@supabase/supabase-js` + `@supabase/ssr`) — admin identity only. Schema owned by this package via migrations at `packages/admin/supabase/migrations/*.sql`.
- `@tanstack/react-query` — client-side cache for on-chain reads; reuses the pattern already used by `packages/explorer`.
- `otpauth` + `qrcode` — TOTP secret generation and QR rendering (both server-side).
- `bcrypt` — hashing backup codes.
- `zod` — request body validation in Route Handlers.

### 2.3 Units and boundaries

Three units with explicit responsibilities:

1. **Auth unit** (`src/app/(auth)/*` + `src/lib/auth/*`) — invite acceptance, login, 2FA setup and verification, session middleware. Depends only on Supabase.
2. **Dashboard unit** (`src/app/(dashboard)/*`) — protected pages for analytics and agent lookups. Depends on Auth unit (session) and the on-chain reader.
3. **On-chain reader** (`src/lib/chain/*`) — thin wrapper over the existing `@aip/api` / subgraph clients. Read-only. Independently testable with mocked clients.

There are no public pages outside `(auth)` and `(dashboard)`.

## 3. Data Model (Supabase)

All tables live in the Supabase `public` schema with Row-Level Security enabled. Admin identity lives entirely in Supabase; no admin identity is written on-chain.

### 3.1 `admins`

| column | type | notes |
|---|---|---|
| `id` | `uuid` PK | matches `auth.users.id` |
| `email` | `text` unique not null | |
| `role` | `text` not null | `super_admin` or `admin`; check constraint enforces |
| `totp_secret` | `text` | encrypted via `pgsodium`; null until 2FA is set up |
| `totp_verified_at` | `timestamptz` | null until first successful TOTP verify |
| `created_at` | `timestamptz` default `now()` | |
| `last_login_at` | `timestamptz` | |

### 3.2 `invite_codes`

| column | type | notes |
|---|---|---|
| `code` | `text` PK | 16-char base32, server-generated with CSPRNG |
| `role` | `text` not null | role granted on redemption |
| `created_by` | `uuid` FK → `admins.id` | null only for the synthetic bootstrap row |
| `created_at` | `timestamptz` default `now()` | |
| `expires_at` | `timestamptz` not null | `created_at + interval '7 days'` |
| `redeemed_by` | `uuid` FK → `admins.id` | null until used |
| `redeemed_at` | `timestamptz` | single-use — once set, the code cannot be reused |

### 3.3 `backup_codes`

| column | type | notes |
|---|---|---|
| `id` | `uuid` PK default `gen_random_uuid()` | |
| `admin_id` | `uuid` FK → `admins.id` on delete cascade | |
| `code_hash` | `text` not null | `bcrypt` hash of the plain code |
| `used_at` | `timestamptz` | null until consumed; single-use enforced |

Each admin gets 8 rows at 2FA setup.

### 3.4 `audit_log` (append-only)

| column | type | notes |
|---|---|---|
| `id` | `uuid` PK default `gen_random_uuid()` | |
| `actor_id` | `uuid` FK → `admins.id` | nullable for pre-auth events (e.g. failed login) |
| `action` | `text` not null | enum of: `invite.created`, `invite.redeemed`, `login.success`, `login.failure`, `2fa.setup`, `2fa.verified`, `backup_code.used`, `admin.role_changed`, `admin.removed` |
| `target_id` | `uuid` | nullable; the admin being acted upon, if different from actor |
| `ip` | `inet` | |
| `user_agent` | `text` | |
| `metadata` | `jsonb` default `'{}'` | |
| `created_at` | `timestamptz` default `now()` | |

No `UPDATE` or `DELETE` policies — append-only by RLS.

### 3.5 Sessions

Supabase Auth owns the session cookie. 2FA state is tracked via a short-lived cookie flag `pending_totp` set at login and cleared after successful TOTP verification. `totp_verified_at` on the `admins` row is the durable record of whether the admin has ever completed 2FA setup.

### 3.6 RLS policies

- `admins` — each row readable by its owner. `super_admin` can read/update any row except another admin's `totp_secret` or `totp_verified_at` (those are server-only writes).
- `invite_codes` — `super_admin` can read/insert. Redemption uses the service role key; no client writes.
- `backup_codes` — no client access. Service role only.
- `audit_log` — `super_admin` read-only. Inserts via service role only.

## 4. Authentication Flows

All flows are implemented in Next.js Route Handlers. The browser never receives the service role key or the raw TOTP secret.

### 4.1 Accept invite (signup)

1. User visits `/invite?code=XYZ`.
2. Client POSTs `{ code, email, password }` to `/api/auth/accept-invite`.
3. Server (inside a transaction):
   - Verify invite row exists, `expires_at > now()`, `redeemed_at IS NULL`.
   - `supabase.auth.admin.createUser({ email, password, email_confirm: true })`.
   - Insert `admins` row with role from invite.
   - Set `redeemed_by` and `redeemed_at` on the invite.
   - Write `invite.redeemed` audit row.
4. Redirect to `/setup-2fa` (session is set; middleware blocks dashboard because `totp_verified_at IS NULL`).

### 4.2 Bootstrap first admin

When no admin exists, the server also accepts the value of `BOOTSTRAP_INVITE_CODE` (env var) as a valid invite granting `super_admin`. It is consumed atomically by inserting a synthetic row into `invite_codes` with matching `code`, `role = 'super_admin'`, and `redeemed_at = now()`. Subsequent attempts to reuse the bootstrap code fail on primary key conflict.

### 4.3 First-time 2FA setup

1. `/setup-2fa` generates a TOTP secret server-side (`otpauth`), encrypts it, writes to `admins.totp_secret`, returns the `otpauth://` URI.
2. Page renders the QR code; user scans with an authenticator app.
3. User enters 6-digit code → POST `/api/auth/verify-2fa-setup`.
4. On success:
   - Set `totp_verified_at = now()`.
   - Generate 8 backup codes (8-char alphanumeric, CSPRNG).
   - Return them **once** in the response body.
   - Store bcrypt hashes in `backup_codes`.
   - Write `2fa.setup` audit row.
5. Page explicitly warns the codes will not be shown again and requires a "I have saved these" click before redirecting to the dashboard.

### 4.4 Login (returning admin)

1. `/login` — email + password → `supabase.auth.signInWithPassword`.
2. If `admins.totp_verified_at IS NOT NULL`, server sets cookie `pending_totp=1` and redirects to `/verify-2fa`.
3. User enters a 6-digit TOTP, or clicks "use backup code" and enters an 8-char code.
4. Server verifies against the current TOTP window, or iterates unused `backup_codes` rows and `bcrypt.compare` against each hash.
5. Backup code match → set `used_at`, write `backup_code.used` audit row.
6. On success: clear `pending_totp`, update `last_login_at`, write `login.success` audit row, redirect to dashboard.
7. On failure: write `login.failure` audit row with IP. After 5 failures in 15 minutes from the same IP the endpoint returns 429 until the window rolls off.

### 4.5 Middleware gate

`src/middleware.ts` runs on every request matching `/((?!api|_next|static).*)`:

1. Request path is under `(dashboard)` and there is no Supabase session → redirect to `/login`.
2. Session exists but `admins.totp_verified_at IS NULL` → redirect to `/setup-2fa`.
3. Cookie `pending_totp=1` is set → redirect to `/verify-2fa`.
4. Otherwise → allow.

Paths under `(auth)` are always allowed. API routes are authorized per-endpoint.

### 4.6 Recovery

Backup codes only. No super-admin reset in v1. An admin who loses both their device and their backup codes must be re-invited: a super-admin deletes the stale `admins` row and issues a fresh invite. This is exposed in the `/settings/admins` page as a "remove admin" action.

## 5. Route Map

```
packages/admin/src/app/
├── (auth)/
│   ├── invite/page.tsx          # /invite?code=XYZ → accept form
│   ├── login/page.tsx
│   ├── setup-2fa/page.tsx       # QR + verify
│   └── verify-2fa/page.tsx      # TOTP or backup code
│
├── (dashboard)/
│   ├── layout.tsx               # sidebar + topbar, shadcn
│   ├── page.tsx                 # / → Protocol Overview
│   ├── agents/
│   │   ├── page.tsx             # paginated agents table
│   │   └── [did]/page.tsx       # agent detail (read-only)
│   └── settings/
│       ├── invites/page.tsx     # list + generate (super_admin)
│       └── admins/page.tsx      # list + remove (super_admin)
│
├── api/
│   ├── auth/
│   │   ├── accept-invite/route.ts
│   │   ├── verify-2fa-setup/route.ts
│   │   ├── verify-2fa/route.ts
│   │   └── logout/route.ts
│   └── admin/
│       ├── invites/route.ts     # POST create, GET list (super_admin)
│       └── admins/route.ts      # GET list, DELETE (super_admin)
│
└── middleware.ts
```

## 6. Dashboard Views (v1)

### 6.1 Protocol Overview — `/`

A single scrollable page with stat cards:

- Total agents registered
- Agents by KYC status (approved / rejected / pending)
- Total endorsements given
- Total fees collected

Each card fetches via TanStack Query from the on-chain reader with a 30-second stale time. Cards show a skeleton during first load and a muted "last updated" timestamp.

### 6.2 Agents table — `/agents`

Server-rendered paginated table (25 rows per page) with client-side filter and search.

Columns: DID, owner address, KYC score, reputation score, status, registered_at.

Row click → `/agents/[did]` detail page. Detail page is read-only in v1 (metadata, on-chain stats, endorsement count). No mutation actions.

## 7. UI & Components

shadcn components used in v1: `button`, `input`, `form`, `card`, `table`, `badge`, `dropdown-menu`, `dialog`, `sonner`, `tabs`, `skeleton`, `avatar`, `separator`.

Dashboard layout: collapsible left sidebar (Overview, Agents, Settings), top bar with admin email and sign-out menu. Dark mode default.

## 8. Error Handling

- Route handlers return typed JSON: `{ error: { code: string, message: string } }`.
- UI surfaces errors via `sonner` toasts; form-field errors via the shadcn `form` primitives.
- Invalid or expired invite → dedicated page state with a generic "request a new invite" message. No detail is leaked about whether the code exists.
- TOTP / backup code: 10 attempts per admin per 10-minute window; `login.failure` also tracked per IP as above.
- Supabase outage → a 503 page with a retry hint rather than a crash.

## 9. Testing Strategy

### 9.1 Auth unit — integration tests

`vitest` + a local Supabase instance (`supabase start`). Each test seeds the database to a known state and verifies:

- Invite redemption happy path writes the admin row and marks the invite redeemed.
- Expired invite is rejected.
- Already-redeemed invite is rejected.
- Bootstrap code is accepted when `admins` is empty and rejected thereafter.
- TOTP verify happy path sets `totp_verified_at`.
- Wrong TOTP is rejected.
- Backup code is single-use — second attempt with the same code is rejected.
- Middleware redirects unauthenticated, not-yet-2FA, and `pending_totp` cases correctly.

Every auth test additionally asserts the expected `audit_log` row was written.

### 9.2 On-chain reader — unit tests

Mock `@aip/api` / subgraph clients. Verify query shapes, error propagation, and TanStack Query cache keys.

### 9.3 UI — end-to-end smoke

One Playwright test covering: accept invite → set password → scan-and-verify 2FA (using a fixed seeded TOTP secret) → save backup codes → land on dashboard. Run against local Supabase with a seeded invite.

## 10. Environment & Secrets

Required env vars for `packages/admin`:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` — server-only, used by Route Handlers for privileged writes
- `BOOTSTRAP_INVITE_CODE` — one-shot code for the first admin; can be unset once an admin exists
- `AIP_API_URL` / `AIP_SUBGRAPH_URL` — on-chain reader endpoints
- `ADMIN_APP_URL` — absolute URL used in audit log metadata

The service role key and bootstrap code are never shipped to the browser and never committed. `.env.example` is provided in the package.

## 11. Deployment Notes

- Build: `turbo run build --filter=@aip/admin`.
- Deploy target: same platform as `explorer` but under a separate subdomain (e.g. `admin.<domain>`).
- Supabase migrations run in CI before the app is promoted.
- Bootstrap flow: deploy → set `BOOTSTRAP_INVITE_CODE` → first admin signs up → unset the env var on the next deploy.

## 12. Out of Scope (for v1, named explicitly)

- Endorsements feed, oracle commits log, system health dashboard.
- On-chain write actions from the dashboard (oracle commits, governance).
- Super-admin 2FA reset flow.
- Viewer role.
- SSO / SAML.
- Webhooks and notifications.

Each of these can be added as a follow-up module once the shell and analytics views are live.
