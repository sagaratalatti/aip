# Admin Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship an invite-only, 2FA-protected admin dashboard at `packages/admin` with analytics (Protocol Overview, Agents table) backed by Supabase for identity and the existing `@aip/api` for on-chain reads.

**Architecture:** Standalone Next.js 14 App Router app in a new monorepo package, running on port `3002`. Auth unit (Supabase + TOTP + backup codes) is gated by middleware. Dashboard reads on-chain data via the existing API layer. See `docs/superpowers/specs/2026-04-17-admin-dashboard-design.md` for full design.

**Tech Stack:** Next.js 14, TypeScript (strict), Tailwind, shadcn/ui, Supabase (`@supabase/supabase-js` + `@supabase/ssr`), TanStack Query, `otpauth`, `qrcode`, `bcryptjs`, `zod`, Vitest, Playwright.

**Ports:** `3000` explorer · `3001` api · **`3002` admin**.

---

## Task List

- [ ] Task 1: Scaffold `packages/admin` Next.js app
- [ ] Task 2: Install and configure shadcn/ui
- [ ] Task 3: Supabase schema migrations (tables + RLS)
- [ ] Task 4: Supabase client factories (server + browser)
- [ ] Task 5: On-chain reader (`lib/chain`)
- [ ] Task 6: Auth helpers (`lib/auth`) + audit log writer
- [ ] Task 7: Middleware gate
- [ ] Task 8: Accept-invite route + `/invite` page
- [ ] Task 9: 2FA setup route + `/setup-2fa` page
- [ ] Task 10: Login + verify-2fa routes + pages
- [ ] Task 11: Dashboard layout shell
- [ ] Task 12: Protocol Overview page (`/`)
- [ ] Task 13: Agents table page (`/agents`)
- [ ] Task 14: Agent detail page (`/agents/[did]`)
- [ ] Task 15: Super-admin invite management (`/settings/invites`)
- [ ] Task 16: Super-admin admin management (`/settings/admins`)
- [ ] Task 17: End-to-end Playwright smoke test

---

## File Layout Summary

```
packages/admin/
├── package.json
├── tsconfig.json
├── next.config.mjs
├── next-env.d.ts
├── tailwind.config.ts
├── postcss.config.mjs
├── components.json                      # shadcn config
├── vitest.config.ts
├── playwright.config.ts
├── .env.example
├── supabase/
│   └── migrations/
│       ├── 20260417_0001_admins.sql
│       ├── 20260417_0002_invite_codes.sql
│       ├── 20260417_0003_backup_codes.sql
│       ├── 20260417_0004_audit_log.sql
│       └── 20260417_0005_rls_policies.sql
├── tests/
│   ├── unit/
│   │   ├── auth.test.ts
│   │   ├── chain.test.ts
│   │   ├── middleware.test.ts
│   │   ├── accept-invite.test.ts
│   │   ├── verify-2fa-setup.test.ts
│   │   ├── verify-2fa.test.ts
│   │   └── admin-routes.test.ts
│   └── e2e/
│       └── onboarding.spec.ts
└── src/
    ├── middleware.ts
    ├── app/
    │   ├── layout.tsx
    │   ├── globals.css
    │   ├── (auth)/
    │   │   ├── invite/page.tsx
    │   │   ├── login/page.tsx
    │   │   ├── setup-2fa/page.tsx
    │   │   └── verify-2fa/page.tsx
    │   ├── (dashboard)/
    │   │   ├── layout.tsx
    │   │   ├── page.tsx
    │   │   ├── agents/
    │   │   │   ├── page.tsx
    │   │   │   └── [did]/page.tsx
    │   │   └── settings/
    │   │       ├── invites/page.tsx
    │   │       └── admins/page.tsx
    │   └── api/
    │       ├── auth/
    │       │   ├── accept-invite/route.ts
    │       │   ├── verify-2fa-setup/route.ts
    │       │   ├── verify-2fa/route.ts
    │       │   └── logout/route.ts
    │       └── admin/
    │           ├── invites/route.ts
    │           └── admins/route.ts
    ├── components/
    │   ├── ui/                          # shadcn output
    │   └── dashboard/
    │       ├── sidebar.tsx
    │       ├── topbar.tsx
    │       └── stat-card.tsx
    └── lib/
        ├── supabase/
        │   ├── server.ts
        │   └── browser.ts
        ├── auth/
        │   ├── session.ts
        │   ├── totp.ts
        │   ├── backup-codes.ts
        │   ├── crypto.ts
        │   └── audit.ts
        ├── chain/
        │   ├── client.ts
        │   ├── agents.ts
        │   └── stats.ts
        └── utils.ts
```

---

## Task 1: Scaffold `packages/admin` Next.js app

**Files:**
- Create: `packages/admin/package.json`
- Create: `packages/admin/tsconfig.json`
- Create: `packages/admin/next.config.mjs`
- Create: `packages/admin/next-env.d.ts`
- Create: `packages/admin/tailwind.config.ts`
- Create: `packages/admin/postcss.config.mjs`
- Create: `packages/admin/.env.example`
- Create: `packages/admin/.gitignore`
- Create: `packages/admin/src/app/layout.tsx`
- Create: `packages/admin/src/app/page.tsx`
- Create: `packages/admin/src/app/globals.css`
- Create: `packages/admin/src/lib/utils.ts`

- [ ] **Step 1: Create `packages/admin/package.json`**

```json
{
  "name": "@aip/admin",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev --port 3002",
    "build": "next build",
    "start": "next start --port 3002",
    "lint": "next lint",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test"
  },
  "dependencies": {
    "@supabase/ssr": "^0.5.2",
    "@supabase/supabase-js": "^2.47.0",
    "@tanstack/react-query": "^5.96.2",
    "bcryptjs": "^2.4.3",
    "class-variance-authority": "^0.7.0",
    "clsx": "^2.1.1",
    "lucide-react": "^0.468.0",
    "next": "14.2.35",
    "otpauth": "^9.3.4",
    "qrcode": "^1.5.4",
    "react": "^18",
    "react-dom": "^18",
    "tailwind-merge": "^3.5.0",
    "tailwindcss-animate": "^1.0.7",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@playwright/test": "^1.48.0",
    "@testing-library/jest-dom": "^6.5.0",
    "@testing-library/react": "^16.0.1",
    "@types/bcryptjs": "^2.4.6",
    "@types/node": "^20",
    "@types/qrcode": "^1.5.5",
    "@types/react": "^18",
    "@types/react-dom": "^18",
    "eslint": "^8",
    "eslint-config-next": "14.2.35",
    "jsdom": "^25.0.1",
    "postcss": "^8",
    "tailwindcss": "^3.4.1",
    "typescript": "^5.7.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 2: Create `packages/admin/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "lib": ["dom", "dom.iterable", "ES2022"],
    "jsx": "preserve",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "allowJs": true,
    "noEmit": true,
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./src/*"] },
    "noUnusedLocals": false,
    "noUnusedParameters": false
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

- [ ] **Step 3: Create `packages/admin/next.config.mjs`**

```js
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: { serverActions: { allowedOrigins: ['localhost:3002'] } },
};

export default nextConfig;
```

- [ ] **Step 4: Create `packages/admin/next-env.d.ts`**

```ts
/// <reference types="next" />
/// <reference types="next/image-types/global" />
```

- [ ] **Step 5: Create `packages/admin/tailwind.config.ts`**

```ts
import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    container: { center: true, padding: '2rem', screens: { '2xl': '1400px' } },
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },
        secondary: { DEFAULT: 'hsl(var(--secondary))', foreground: 'hsl(var(--secondary-foreground))' },
        destructive: { DEFAULT: 'hsl(var(--destructive))', foreground: 'hsl(var(--destructive-foreground))' },
        muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
        accent: { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },
        popover: { DEFAULT: 'hsl(var(--popover))', foreground: 'hsl(var(--popover-foreground))' },
        card: { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },
      },
      borderRadius: { lg: 'var(--radius)', md: 'calc(var(--radius) - 2px)', sm: 'calc(var(--radius) - 4px)' },
    },
  },
  plugins: [require('tailwindcss-animate')],
};

export default config;
```

- [ ] **Step 6: Create `packages/admin/postcss.config.mjs`**

```js
export default {
  plugins: { tailwindcss: {}, autoprefixer: {} },
};
```

- [ ] **Step 7: Create `packages/admin/.env.example`**

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
BOOTSTRAP_INVITE_CODE=
TOTP_ENCRYPTION_KEY=
AIP_API_URL=http://localhost:3001
ADMIN_APP_URL=http://localhost:3002
```

- [ ] **Step 8: Create `packages/admin/.gitignore`**

```
node_modules
.next
.turbo
*.tsbuildinfo
.env
.env.local
playwright-report
test-results
```

- [ ] **Step 9: Create `packages/admin/src/lib/utils.ts`**

```ts
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

- [ ] **Step 10: Create `packages/admin/src/app/globals.css`**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    --background: 0 0% 100%;
    --foreground: 240 10% 3.9%;
    --card: 0 0% 100%;
    --card-foreground: 240 10% 3.9%;
    --popover: 0 0% 100%;
    --popover-foreground: 240 10% 3.9%;
    --primary: 240 5.9% 10%;
    --primary-foreground: 0 0% 98%;
    --secondary: 240 4.8% 95.9%;
    --secondary-foreground: 240 5.9% 10%;
    --muted: 240 4.8% 95.9%;
    --muted-foreground: 240 3.8% 46.1%;
    --accent: 240 4.8% 95.9%;
    --accent-foreground: 240 5.9% 10%;
    --destructive: 0 84.2% 60.2%;
    --destructive-foreground: 0 0% 98%;
    --border: 240 5.9% 90%;
    --input: 240 5.9% 90%;
    --ring: 240 5.9% 10%;
    --radius: 0.5rem;
  }
  .dark {
    --background: 240 10% 3.9%;
    --foreground: 0 0% 98%;
    --card: 240 10% 3.9%;
    --card-foreground: 0 0% 98%;
    --popover: 240 10% 3.9%;
    --popover-foreground: 0 0% 98%;
    --primary: 0 0% 98%;
    --primary-foreground: 240 5.9% 10%;
    --secondary: 240 3.7% 15.9%;
    --secondary-foreground: 0 0% 98%;
    --muted: 240 3.7% 15.9%;
    --muted-foreground: 240 5% 64.9%;
    --accent: 240 3.7% 15.9%;
    --accent-foreground: 0 0% 98%;
    --destructive: 0 62.8% 30.6%;
    --destructive-foreground: 0 0% 98%;
    --border: 240 3.7% 15.9%;
    --input: 240 3.7% 15.9%;
    --ring: 240 4.9% 83.9%;
  }
  * { @apply border-border; }
  body { @apply bg-background text-foreground; }
}
```

- [ ] **Step 11: Create `packages/admin/src/app/layout.tsx`**

```tsx
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AIP Admin',
  description: 'AIP Protocol Admin Dashboard',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>{children}</body>
    </html>
  );
}
```

- [ ] **Step 12: Create `packages/admin/src/app/page.tsx`**

```tsx
export default function Home() {
  return <main className="p-8">AIP Admin (scaffolded)</main>;
}
```

- [ ] **Step 13: Install dependencies and verify build**

Run from repo root:
```bash
pnpm install
pnpm --filter @aip/admin typecheck
pnpm --filter @aip/admin build
```
Expected: `typecheck` exits 0; `build` produces `.next/` output without errors.

- [ ] **Step 14: Verify dev server starts**

```bash
pnpm --filter @aip/admin dev
```
Expected: server on `http://localhost:3002`, page renders "AIP Admin (scaffolded)". Kill with Ctrl-C.

- [ ] **Step 15: Commit**

```bash
git add packages/admin pnpm-lock.yaml
git commit -m "feat(admin): scaffold packages/admin Next.js app"
```

---

## Task 2: Install and configure shadcn/ui

**Files:**
- Create: `packages/admin/components.json`
- Modify: `packages/admin/package.json` (via shadcn CLI adding `@radix-ui/*` deps)
- Create: `packages/admin/src/components/ui/*.tsx` (many)

- [ ] **Step 1: Create `packages/admin/components.json`**

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "default",
  "rsc": true,
  "tsx": true,
  "tailwind": {
    "config": "tailwind.config.ts",
    "css": "src/app/globals.css",
    "baseColor": "zinc",
    "cssVariables": true,
    "prefix": ""
  },
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui",
    "lib": "@/lib",
    "hooks": "@/hooks"
  }
}
```

- [ ] **Step 2: Install shadcn components**

Run from `packages/admin`:
```bash
cd packages/admin && npx shadcn@latest add button input form card table badge dropdown-menu dialog sonner tabs skeleton avatar separator label
```
Expected: all listed files appear in `src/components/ui/`. Accept overwrites if prompted.

- [ ] **Step 3: Verify compile**

```bash
pnpm --filter @aip/admin typecheck
```
Expected: exits 0.

- [ ] **Step 4: Update landing page to prove shadcn works**

Overwrite `packages/admin/src/app/page.tsx`:
```tsx
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';

export default function Home() {
  return (
    <main className="p-8">
      <Card>
        <CardHeader><CardTitle>AIP Admin</CardTitle></CardHeader>
        <CardContent><Button>Scaffolded</Button></CardContent>
      </Card>
    </main>
  );
}
```

- [ ] **Step 5: Build and visually verify**

```bash
pnpm --filter @aip/admin dev
```
Expected: `http://localhost:3002` renders a dark card with a button. Stop server.

- [ ] **Step 6: Commit**

```bash
git add packages/admin pnpm-lock.yaml
git commit -m "feat(admin): install and configure shadcn/ui"
```

---

## Task 3: Supabase schema migrations (tables + RLS)

**Files:**
- Create: `packages/admin/supabase/migrations/20260417_0001_admins.sql`
- Create: `packages/admin/supabase/migrations/20260417_0002_invite_codes.sql`
- Create: `packages/admin/supabase/migrations/20260417_0003_backup_codes.sql`
- Create: `packages/admin/supabase/migrations/20260417_0004_audit_log.sql`
- Create: `packages/admin/supabase/migrations/20260417_0005_rls_policies.sql`

- [ ] **Step 1: Create `admins` migration**

`packages/admin/supabase/migrations/20260417_0001_admins.sql`:
```sql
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
```

- [ ] **Step 2: Create `invite_codes` migration**

`packages/admin/supabase/migrations/20260417_0002_invite_codes.sql`:
```sql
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
```

- [ ] **Step 3: Create `backup_codes` migration**

`packages/admin/supabase/migrations/20260417_0003_backup_codes.sql`:
```sql
create table if not exists public.backup_codes (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.admins(id) on delete cascade,
  code_hash text not null,
  used_at timestamptz
);

create index backup_codes_admin_idx on public.backup_codes(admin_id) where used_at is null;
```

- [ ] **Step 4: Create `audit_log` migration**

`packages/admin/supabase/migrations/20260417_0004_audit_log.sql`:
```sql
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
```

- [ ] **Step 5: Create RLS migration**

`packages/admin/supabase/migrations/20260417_0005_rls_policies.sql`:
```sql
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
```

- [ ] **Step 6: Apply migrations to Supabase**

Use the Supabase MCP `apply_migration` tool for each file in order (0001 → 0005), or run via `supabase db push` if a local CLI is configured. Expected: each migration applies without error.

- [ ] **Step 7: Verify schema via `mcp__supabase__list_tables`**

Expected: all four tables visible under the `public` schema with correct columns and constraints.

- [ ] **Step 8: Commit**

```bash
git add packages/admin/supabase
git commit -m "feat(admin): add Supabase schema migrations (admins, invites, backup codes, audit log, RLS)"
```

---

## Task 4: Supabase client factories (server + browser)

**Files:**
- Create: `packages/admin/src/lib/supabase/server.ts`
- Create: `packages/admin/src/lib/supabase/browser.ts`
- Create: `packages/admin/tests/unit/supabase-clients.test.ts`
- Create: `packages/admin/vitest.config.ts`

- [ ] **Step 1: Create `vitest.config.ts`**

`packages/admin/vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    globals: true,
    setupFiles: ['tests/unit/setup.ts'],
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
});
```

- [ ] **Step 2: Create test setup**

`packages/admin/tests/unit/setup.ts`:
```ts
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
process.env.TOTP_ENCRYPTION_KEY = 'a'.repeat(64); // 32 bytes hex
process.env.BOOTSTRAP_INVITE_CODE = 'BOOTSTRAPCODE0000';
process.env.AIP_API_URL = 'http://localhost:3001';
```

- [ ] **Step 3: Write failing test**

`packages/admin/tests/unit/supabase-clients.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { createServerClient, createServiceClient } from '@/lib/supabase/server';
import { createBrowserClient } from '@/lib/supabase/browser';

describe('supabase clients', () => {
  it('createServerClient returns a client bound to the request cookies', () => {
    const cookieStore = {
      get: (_: string) => undefined,
      set: (_n: string, _v: string) => {},
      remove: (_: string) => {},
    };
    const client = createServerClient(cookieStore as any);
    expect(client).toBeDefined();
    expect(typeof (client as any).auth.getUser).toBe('function');
  });

  it('createServiceClient uses the service role key', () => {
    const client = createServiceClient();
    expect(client).toBeDefined();
  });

  it('createBrowserClient returns a client', () => {
    const client = createBrowserClient();
    expect(client).toBeDefined();
  });
});
```

- [ ] **Step 4: Run test to confirm failure**

```bash
pnpm --filter @aip/admin test
```
Expected: FAIL — modules not found.

- [ ] **Step 5: Create `packages/admin/src/lib/supabase/server.ts`**

```ts
import { createServerClient as createSSRClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

type CookieStore = {
  get: (name: string) => { value: string } | undefined | string;
  set: (name: string, value: string, options?: Record<string, unknown>) => void;
  remove: (name: string, options?: Record<string, unknown>) => void;
};

export function createServerClient(cookieStore: CookieStore) {
  return createSSRClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name) {
          const v = cookieStore.get(name);
          if (!v) return undefined;
          return typeof v === 'string' ? v : v.value;
        },
        set(name, value, options) {
          cookieStore.set(name, value, options);
        },
        remove(name, options) {
          cookieStore.remove(name, options);
        },
      },
    },
  );
}

export function createServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
```

- [ ] **Step 6: Create `packages/admin/src/lib/supabase/browser.ts`**

```ts
import { createBrowserClient as createSSRBrowserClient } from '@supabase/ssr';

export function createBrowserClient() {
  return createSSRBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
```

- [ ] **Step 7: Run test to confirm pass**

```bash
pnpm --filter @aip/admin test
```
Expected: 3 tests pass.

- [ ] **Step 8: Commit**

```bash
git add packages/admin
git commit -m "feat(admin): add Supabase client factories (server, service, browser)"
```

---

## Task 5: On-chain reader (`lib/chain`)

**Files:**
- Create: `packages/admin/src/lib/chain/client.ts`
- Create: `packages/admin/src/lib/chain/agents.ts`
- Create: `packages/admin/src/lib/chain/stats.ts`
- Create: `packages/admin/tests/unit/chain.test.ts`

- [ ] **Step 1: Write failing test**

`packages/admin/tests/unit/chain.test.ts`:
```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getProtocolStats } from '@/lib/chain/stats';
import { listAgents, getAgentByDid } from '@/lib/chain/agents';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as any;
});

describe('chain.stats.getProtocolStats', () => {
  it('returns normalized stats from /v1/agents/stats', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        totalAgents: 42,
        kycApproved: 30,
        kycRejected: 5,
        kycPending: 7,
        endorsements: 123,
        feesCollectedWei: '1000000000000000000',
      }),
    });
    const stats = await getProtocolStats();
    expect(stats.totalAgents).toBe(42);
    expect(stats.kyc.approved).toBe(30);
    expect(stats.endorsements).toBe(123);
    expect(stats.feesCollectedWei).toBe('1000000000000000000');
  });

  it('throws on non-ok response', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, text: async () => 'err' });
    await expect(getProtocolStats()).rejects.toThrow();
  });
});

describe('chain.agents.listAgents', () => {
  it('returns paginated rows', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        rows: [{ did: 'did:aip:1', owner: '0xabc', kycScore: 80, reputation: 500, status: 'active', registeredAt: '2026-04-01T00:00:00Z' }],
        total: 1,
      }),
    });
    const result = await listAgents({ page: 1, pageSize: 25 });
    expect(result.rows).toHaveLength(1);
    expect(result.total).toBe(1);
  });
});

describe('chain.agents.getAgentByDid', () => {
  it('returns a single agent', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ did: 'did:aip:1', owner: '0xabc', kycScore: 80, reputation: 500, status: 'active', registeredAt: '2026-04-01T00:00:00Z' }),
    });
    const agent = await getAgentByDid('did:aip:1');
    expect(agent?.did).toBe('did:aip:1');
  });

  it('returns null for 404', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 404, text: async () => 'not found' });
    const agent = await getAgentByDid('did:aip:missing');
    expect(agent).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to confirm failure**

```bash
pnpm --filter @aip/admin test tests/unit/chain.test.ts
```
Expected: FAIL — modules not found.

- [ ] **Step 3: Create `packages/admin/src/lib/chain/client.ts`**

```ts
const API_BASE = process.env.AIP_API_URL || 'http://localhost:3001';

export async function chainFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { cache: 'no-store' });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`chainFetch ${path} failed: ${res.status} ${body}`);
  }
  return (await res.json()) as T;
}

export async function chainFetchMaybe<T>(path: string): Promise<T | null> {
  const res = await fetch(`${API_BASE}${path}`, { cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`chainFetch ${path} failed: ${res.status} ${body}`);
  }
  return (await res.json()) as T;
}
```

- [ ] **Step 4: Create `packages/admin/src/lib/chain/stats.ts`**

```ts
import { chainFetch } from './client';

export type ProtocolStats = {
  totalAgents: number;
  kyc: { approved: number; rejected: number; pending: number };
  endorsements: number;
  feesCollectedWei: string;
};

type RawStats = {
  totalAgents: number;
  kycApproved: number;
  kycRejected: number;
  kycPending: number;
  endorsements: number;
  feesCollectedWei: string;
};

export async function getProtocolStats(): Promise<ProtocolStats> {
  const raw = await chainFetch<RawStats>('/v1/agents/stats');
  return {
    totalAgents: raw.totalAgents,
    kyc: { approved: raw.kycApproved, rejected: raw.kycRejected, pending: raw.kycPending },
    endorsements: raw.endorsements,
    feesCollectedWei: raw.feesCollectedWei,
  };
}
```

- [ ] **Step 5: Create `packages/admin/src/lib/chain/agents.ts`**

```ts
import { chainFetch, chainFetchMaybe } from './client';

export type Agent = {
  did: string;
  owner: string;
  kycScore: number;
  reputation: number;
  status: string;
  registeredAt: string;
};

export type ListAgentsResult = { rows: Agent[]; total: number };

export async function listAgents(opts: { page: number; pageSize: number; query?: string }): Promise<ListAgentsResult> {
  const params = new URLSearchParams({
    page: String(opts.page),
    pageSize: String(opts.pageSize),
  });
  if (opts.query) params.set('q', opts.query);
  return chainFetch<ListAgentsResult>(`/v1/agents?${params.toString()}`);
}

export async function getAgentByDid(did: string): Promise<Agent | null> {
  return chainFetchMaybe<Agent>(`/v1/agents/${encodeURIComponent(did)}`);
}
```

- [ ] **Step 6: Run test to confirm pass**

```bash
pnpm --filter @aip/admin test tests/unit/chain.test.ts
```
Expected: all chain tests pass.

- [ ] **Step 7: Commit**

```bash
git add packages/admin
git commit -m "feat(admin): add on-chain reader for protocol stats and agents"
```

---

## Task 6: Auth helpers (`lib/auth`) + audit log writer

**Files:**
- Create: `packages/admin/src/lib/auth/crypto.ts`
- Create: `packages/admin/src/lib/auth/totp.ts`
- Create: `packages/admin/src/lib/auth/backup-codes.ts`
- Create: `packages/admin/src/lib/auth/session.ts`
- Create: `packages/admin/src/lib/auth/audit.ts`
- Create: `packages/admin/tests/unit/auth.test.ts`

- [ ] **Step 1: Write failing tests**

`packages/admin/tests/unit/auth.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { encryptSecret, decryptSecret } from '@/lib/auth/crypto';
import { generateTotpSecret, verifyTotp, totpUri } from '@/lib/auth/totp';
import { generateBackupCodes, hashBackupCode, matchBackupCode } from '@/lib/auth/backup-codes';

describe('auth.crypto', () => {
  it('encrypts and decrypts a secret round-trip', () => {
    const secret = 'JBSWY3DPEHPK3PXP';
    const cipher = encryptSecret(secret);
    expect(cipher).not.toContain(secret);
    const plain = decryptSecret(cipher);
    expect(plain).toBe(secret);
  });

  it('rejects tampered ciphertext', () => {
    const cipher = encryptSecret('secret');
    const tampered = cipher.slice(0, -4) + 'zzzz';
    expect(() => decryptSecret(tampered)).toThrow();
  });
});

describe('auth.totp', () => {
  it('generates a valid base32 secret', () => {
    const s = generateTotpSecret();
    expect(s.length).toBeGreaterThanOrEqual(16);
    expect(/^[A-Z2-7]+$/.test(s)).toBe(true);
  });

  it('verifies its own code', () => {
    const secret = generateTotpSecret();
    const uri = totpUri(secret, 'test@example.com');
    expect(uri).toMatch(/^otpauth:\/\/totp\//);
    // Use otpauth to generate current code for self-verification
    const { TOTP, Secret } = require('otpauth');
    const totp = new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30 });
    const code = totp.generate();
    expect(verifyTotp(secret, code)).toBe(true);
  });

  it('rejects a wrong code', () => {
    const secret = generateTotpSecret();
    expect(verifyTotp(secret, '000000')).toBe(false);
  });
});

describe('auth.backup-codes', () => {
  it('generates 8 distinct 8-char codes', () => {
    const codes = generateBackupCodes();
    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
    codes.forEach((c) => expect(c).toMatch(/^[A-Z0-9]{8}$/));
  });

  it('hash is not equal to plain code', async () => {
    const hash = await hashBackupCode('ABCDEFGH');
    expect(hash).not.toBe('ABCDEFGH');
    expect(await matchBackupCode('ABCDEFGH', hash)).toBe(true);
    expect(await matchBackupCode('WRONGGGG', hash)).toBe(false);
  });
});
```

- [ ] **Step 2: Run to confirm failure**

```bash
pnpm --filter @aip/admin test tests/unit/auth.test.ts
```
Expected: FAIL.

- [ ] **Step 3: Create `packages/admin/src/lib/auth/crypto.ts`**

```ts
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGO = 'aes-256-gcm';

function key() {
  const hex = process.env.TOTP_ENCRYPTION_KEY;
  if (!hex || hex.length !== 64) {
    throw new Error('TOTP_ENCRYPTION_KEY must be 64 hex chars (32 bytes)');
  }
  return Buffer.from(hex, 'hex');
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, key(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
}

export function decryptSecret(cipher: string): string {
  const [ivB64, tagB64, dataB64] = cipher.split(':');
  if (!ivB64 || !tagB64 || !dataB64) throw new Error('invalid ciphertext');
  const decipher = createDecipheriv(ALGO, key(), Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const dec = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]);
  return dec.toString('utf8');
}
```

- [ ] **Step 4: Create `packages/admin/src/lib/auth/totp.ts`**

```ts
import { TOTP, Secret } from 'otpauth';

export function generateTotpSecret(): string {
  return new Secret({ size: 20 }).base32;
}

export function totpUri(secretBase32: string, label: string): string {
  const totp = new TOTP({
    issuer: 'AIP Admin',
    label,
    secret: Secret.fromBase32(secretBase32),
    digits: 6,
    period: 30,
  });
  return totp.toString();
}

export function verifyTotp(secretBase32: string, token: string): boolean {
  const totp = new TOTP({ secret: Secret.fromBase32(secretBase32), digits: 6, period: 30 });
  const delta = totp.validate({ token, window: 1 });
  return delta !== null;
}
```

- [ ] **Step 5: Create `packages/admin/src/lib/auth/backup-codes.ts`**

```ts
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export function generateBackupCodes(count = 8, length = 8): string[] {
  const codes = new Set<string>();
  while (codes.size < count) {
    const bytes = randomBytes(length);
    let s = '';
    for (let i = 0; i < length; i++) s += ALPHABET[bytes[i] % ALPHABET.length];
    codes.add(s);
  }
  return [...codes];
}

export async function hashBackupCode(code: string): Promise<string> {
  return bcrypt.hash(code, 10);
}

export async function matchBackupCode(code: string, hash: string): Promise<boolean> {
  return bcrypt.compare(code, hash);
}
```

- [ ] **Step 6: Create `packages/admin/src/lib/auth/session.ts`**

```ts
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
  const supabase = createServerClient(cookieStore as any);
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
```

- [ ] **Step 7: Create `packages/admin/src/lib/auth/audit.ts`**

```ts
import { createServiceClient } from '@/lib/supabase/server';

export type AuditAction =
  | 'invite.created'
  | 'invite.redeemed'
  | 'login.success'
  | 'login.failure'
  | '2fa.setup'
  | '2fa.verified'
  | 'backup_code.used'
  | 'admin.role_changed'
  | 'admin.removed';

export async function writeAuditLog(params: {
  actorId: string | null;
  action: AuditAction;
  targetId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const supabase = createServiceClient();
  await supabase.from('audit_log').insert({
    actor_id: params.actorId,
    action: params.action,
    target_id: params.targetId ?? null,
    ip: params.ip ?? null,
    user_agent: params.userAgent ?? null,
    metadata: params.metadata ?? {},
  });
}
```

- [ ] **Step 8: Run test to confirm pass**

```bash
pnpm --filter @aip/admin test tests/unit/auth.test.ts
```
Expected: all auth tests pass.

- [ ] **Step 9: Commit**

```bash
git add packages/admin
git commit -m "feat(admin): add auth helpers (crypto, TOTP, backup codes, session, audit)"
```

---

## Task 7: Middleware gate

**Files:**
- Create: `packages/admin/src/middleware.ts`
- Create: `packages/admin/tests/unit/middleware.test.ts`

- [ ] **Step 1: Write failing test**

`packages/admin/tests/unit/middleware.test.ts`:
```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const getUserMock = vi.fn();
const selectMock = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: () => ({
    auth: { getUser: getUserMock },
    from: () => ({ select: () => ({ eq: () => ({ single: selectMock }) }) }),
  }),
  createServiceClient: () => ({}),
}));

import { middleware } from '@/middleware';

function buildReq(pathname: string, cookies: Record<string, string> = {}) {
  const url = new URL(`http://localhost:3002${pathname}`);
  return {
    nextUrl: url,
    url: url.toString(),
    cookies: {
      get: (k: string) => (cookies[k] ? { value: cookies[k] } : undefined),
      getAll: () => Object.entries(cookies).map(([name, value]) => ({ name, value })),
      set: () => {},
    },
    headers: new Headers(),
  } as any;
}

beforeEach(() => {
  getUserMock.mockReset();
  selectMock.mockReset();
});

describe('middleware', () => {
  it('redirects unauthenticated dashboard request to /login', async () => {
    getUserMock.mockResolvedValue({ data: { user: null } });
    const res = await middleware(buildReq('/'));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toContain('/login');
  });

  it('redirects admin with null totp_verified_at to /setup-2fa', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    selectMock.mockResolvedValue({ data: { totp_verified_at: null } });
    const res = await middleware(buildReq('/'));
    expect(res.headers.get('location')).toContain('/setup-2fa');
  });

  it('redirects to /verify-2fa when pending_totp=1', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    selectMock.mockResolvedValue({ data: { totp_verified_at: '2026-01-01T00:00:00Z' } });
    const res = await middleware(buildReq('/', { pending_totp: '1' }));
    expect(res.headers.get('location')).toContain('/verify-2fa');
  });

  it('allows verified admin into dashboard', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    selectMock.mockResolvedValue({ data: { totp_verified_at: '2026-01-01T00:00:00Z' } });
    const res = await middleware(buildReq('/'));
    expect(res.headers.get('location')).toBeNull();
  });

  it('allows /login path through without session', async () => {
    getUserMock.mockResolvedValue({ data: { user: null } });
    const res = await middleware(buildReq('/login'));
    expect(res.headers.get('location')).toBeNull();
  });
});
```

- [ ] **Step 2: Run to confirm failure**

```bash
pnpm --filter @aip/admin test tests/unit/middleware.test.ts
```
Expected: FAIL — module not found.

- [ ] **Step 3: Create `packages/admin/src/middleware.ts`**

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';

const AUTH_PATHS = ['/login', '/invite', '/setup-2fa', '/verify-2fa'];
const PUBLIC_API = ['/api/auth/'];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (AUTH_PATHS.some((p) => pathname.startsWith(p))) return NextResponse.next();
  if (PUBLIC_API.some((p) => pathname.startsWith(p))) return NextResponse.next();
  if (pathname.startsWith('/_next') || pathname.startsWith('/static')) return NextResponse.next();

  const supabase = createServerClient({
    get: (name: string) => req.cookies.get(name)?.value,
    set: () => {},
    remove: () => {},
  } as any);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL('/login', req.url));

  const { data: admin } = await supabase
    .from('admins')
    .select('totp_verified_at')
    .eq('id', user.id)
    .single();

  if (!admin || !admin.totp_verified_at) {
    return NextResponse.redirect(new URL('/setup-2fa', req.url));
  }
  if (req.cookies.get('pending_totp')?.value === '1') {
    return NextResponse.redirect(new URL('/verify-2fa', req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
```

- [ ] **Step 4: Run test to confirm pass**

```bash
pnpm --filter @aip/admin test tests/unit/middleware.test.ts
```
Expected: all middleware tests pass.

- [ ] **Step 5: Commit**

```bash
git add packages/admin
git commit -m "feat(admin): add session middleware gate"
```

---

## Task 8: Accept-invite route + `/invite` page

**Files:**
- Create: `packages/admin/src/app/api/auth/accept-invite/route.ts`
- Create: `packages/admin/src/app/(auth)/invite/page.tsx`
- Create: `packages/admin/tests/unit/accept-invite.test.ts`

- [ ] **Step 1: Write failing test**

`packages/admin/tests/unit/accept-invite.test.ts`:
```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const createUserMock = vi.fn();
const inviteSelectMock = vi.fn();
const inviteUpdateMock = vi.fn();
const adminsInsertMock = vi.fn();
const auditInsertMock = vi.fn();
const adminsCountMock = vi.fn();
const inviteInsertMock = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }),
  createServiceClient: () => ({
    auth: { admin: { createUser: createUserMock } },
    from: (table: string) => {
      if (table === 'invite_codes') {
        return {
          select: () => ({ eq: () => ({ single: inviteSelectMock }) }),
          update: () => ({ eq: inviteUpdateMock }),
          insert: inviteInsertMock,
        };
      }
      if (table === 'admins') {
        return {
          insert: adminsInsertMock,
          select: () => ({ head: () => ({ count: adminsCountMock }) }),
        };
      }
      if (table === 'audit_log') {
        return { insert: auditInsertMock };
      }
      return {};
    },
  }),
}));

import { POST } from '@/app/api/auth/accept-invite/route';

beforeEach(() => {
  [createUserMock, inviteSelectMock, inviteUpdateMock, adminsInsertMock, auditInsertMock, adminsCountMock, inviteInsertMock]
    .forEach((m) => m.mockReset());
});

function req(body: Record<string, unknown>) {
  return new Request('http://localhost:3002/api/auth/accept-invite', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/auth/accept-invite', () => {
  it('redeems a valid invite and creates admin', async () => {
    inviteSelectMock.mockResolvedValue({
      data: { code: 'CODE', role: 'admin', expires_at: new Date(Date.now() + 86400000).toISOString(), redeemed_at: null },
    });
    createUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminsInsertMock.mockResolvedValue({ error: null });
    inviteUpdateMock.mockResolvedValue({ error: null });
    auditInsertMock.mockResolvedValue({ error: null });

    const res = await POST(req({ code: 'CODE', email: 'a@b.co', password: 'x'.repeat(12) }));
    expect(res.status).toBe(200);
    expect(createUserMock).toHaveBeenCalled();
    expect(adminsInsertMock).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1', role: 'admin' }));
    expect(auditInsertMock).toHaveBeenCalled();
  });

  it('rejects expired invite', async () => {
    inviteSelectMock.mockResolvedValue({
      data: { code: 'CODE', role: 'admin', expires_at: new Date(Date.now() - 1000).toISOString(), redeemed_at: null },
    });
    const res = await POST(req({ code: 'CODE', email: 'a@b.co', password: 'x'.repeat(12) }));
    expect(res.status).toBe(400);
  });

  it('rejects already-redeemed invite', async () => {
    inviteSelectMock.mockResolvedValue({
      data: { code: 'CODE', role: 'admin', expires_at: new Date(Date.now() + 86400000).toISOString(), redeemed_at: new Date().toISOString() },
    });
    const res = await POST(req({ code: 'CODE', email: 'a@b.co', password: 'x'.repeat(12) }));
    expect(res.status).toBe(400);
  });

  it('accepts bootstrap code when no admins exist', async () => {
    inviteSelectMock.mockResolvedValue({ data: null });
    adminsCountMock.mockResolvedValue({ count: 0 });
    inviteInsertMock.mockResolvedValue({ error: null });
    createUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminsInsertMock.mockResolvedValue({ error: null });
    auditInsertMock.mockResolvedValue({ error: null });

    const res = await POST(req({ code: 'BOOTSTRAPCODE0000', email: 'a@b.co', password: 'x'.repeat(12) }));
    expect(res.status).toBe(200);
    expect(adminsInsertMock).toHaveBeenCalledWith(expect.objectContaining({ role: 'super_admin' }));
  });

  it('rejects bootstrap code when admins exist', async () => {
    inviteSelectMock.mockResolvedValue({ data: null });
    adminsCountMock.mockResolvedValue({ count: 3 });
    const res = await POST(req({ code: 'BOOTSTRAPCODE0000', email: 'a@b.co', password: 'x'.repeat(12) }));
    expect(res.status).toBe(400);
  });
});
```

- [ ] **Step 2: Run to confirm failure**

```bash
pnpm --filter @aip/admin test tests/unit/accept-invite.test.ts
```
Expected: FAIL — route not found.

- [ ] **Step 3: Create `packages/admin/src/app/api/auth/accept-invite/route.ts`**

```ts
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceClient } from '@/lib/supabase/server';
import { writeAuditLog } from '@/lib/auth/audit';

export const runtime = 'nodejs';

const bodySchema = z.object({
  code: z.string().min(8).max(32),
  email: z.string().email(),
  password: z.string().min(12),
});

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: 'bad_request', message: 'invalid input' } }, { status: 400 });
  }
  const { code, email, password } = parsed.data;
  const service = createServiceClient();

  const { data: invite } = await service
    .from('invite_codes')
    .select('code, role, expires_at, redeemed_at')
    .eq('code', code)
    .single();

  let role: 'super_admin' | 'admin' | null = null;

  if (invite) {
    if (invite.redeemed_at) return NextResponse.json({ error: { code: 'invalid_invite', message: 'invalid or expired' } }, { status: 400 });
    if (new Date(invite.expires_at) <= new Date()) return NextResponse.json({ error: { code: 'invalid_invite', message: 'invalid or expired' } }, { status: 400 });
    role = invite.role as 'super_admin' | 'admin';
  } else if (code === process.env.BOOTSTRAP_INVITE_CODE) {
    const { count } = await service.from('admins').select('id', { head: true, count: 'exact' });
    if ((count ?? 0) > 0) {
      return NextResponse.json({ error: { code: 'invalid_invite', message: 'invalid or expired' } }, { status: 400 });
    }
    // Synthesize an invite row so redemption is atomic.
    const { error } = await service.from('invite_codes').insert({
      code,
      role: 'super_admin',
      expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      created_by: null,
    });
    if (error) return NextResponse.json({ error: { code: 'conflict', message: 'bootstrap in use' } }, { status: 409 });
    role = 'super_admin';
  } else {
    return NextResponse.json({ error: { code: 'invalid_invite', message: 'invalid or expired' } }, { status: 400 });
  }

  const { data: created, error: createErr } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (createErr || !created?.user) {
    return NextResponse.json({ error: { code: 'signup_failed', message: 'could not create user' } }, { status: 400 });
  }

  const { error: insertErr } = await service.from('admins').insert({
    id: created.user.id,
    email,
    role,
  });
  if (insertErr) {
    return NextResponse.json({ error: { code: 'signup_failed', message: 'could not create admin' } }, { status: 500 });
  }

  await service
    .from('invite_codes')
    .update({ redeemed_by: created.user.id, redeemed_at: new Date().toISOString() })
    .eq('code', code);

  await writeAuditLog({
    actorId: created.user.id,
    action: 'invite.redeemed',
    metadata: { email, role },
    ip: req.headers.get('x-forwarded-for'),
    userAgent: req.headers.get('user-agent'),
  });

  return NextResponse.json({ ok: true, next: '/setup-2fa' });
}
```

- [ ] **Step 4: Run test to confirm pass**

```bash
pnpm --filter @aip/admin test tests/unit/accept-invite.test.ts
```
Expected: all accept-invite tests pass.

- [ ] **Step 5: Create `packages/admin/src/app/(auth)/invite/page.tsx`**

```tsx
'use client';
import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';

export default function InvitePage() {
  const params = useSearchParams();
  const router = useRouter();
  const [code, setCode] = useState(params.get('code') ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await fetch('/api/auth/accept-invite', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code, email, password }),
    });
    const body = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(body.error?.message ?? 'Something went wrong');
      return;
    }
    router.push(body.next ?? '/setup-2fa');
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Accept Invite</CardTitle>
          <CardDescription>Create your admin account with the invite code.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <Label htmlFor="code">Invite code</Label>
              <Input id="code" value={code} onChange={(e) => setCode(e.target.value)} required />
            </div>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <Label htmlFor="password">Password (min 12 chars)</Label>
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={12} />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? 'Creating…' : 'Create account'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
```

- [ ] **Step 6: Commit**

```bash
git add packages/admin
git commit -m "feat(admin): accept-invite route + /invite page with bootstrap fallback"
```

---

## Task 9: 2FA setup route + `/setup-2fa` page

**Files:**
- Create: `packages/admin/src/app/api/auth/verify-2fa-setup/route.ts`
- Create: `packages/admin/src/app/(auth)/setup-2fa/page.tsx`
- Create: `packages/admin/tests/unit/verify-2fa-setup.test.ts`

- [ ] **Step 1: Write failing test**

`packages/admin/tests/unit/verify-2fa-setup.test.ts`:
```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { generateTotpSecret } from '@/lib/auth/totp';
import { encryptSecret } from '@/lib/auth/crypto';

const getUserMock = vi.fn();
const adminSelectMock = vi.fn();
const adminUpdateMock = vi.fn();
const backupInsertMock = vi.fn();
const auditInsertMock = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: () => ({ auth: { getUser: getUserMock } }),
  createServiceClient: () => ({
    from: (t: string) => {
      if (t === 'admins') return {
        select: () => ({ eq: () => ({ single: adminSelectMock }) }),
        update: () => ({ eq: adminUpdateMock }),
      };
      if (t === 'backup_codes') return { insert: backupInsertMock };
      if (t === 'audit_log') return { insert: auditInsertMock };
      return {};
    },
  }),
}));

vi.mock('next/headers', () => ({
  cookies: () => ({ get: () => undefined, set: () => {}, remove: () => {} }),
}));

import { POST } from '@/app/api/auth/verify-2fa-setup/route';

beforeEach(() => {
  [getUserMock, adminSelectMock, adminUpdateMock, backupInsertMock, auditInsertMock].forEach((m) => m.mockReset());
});

function req(body: Record<string, unknown>) {
  return new Request('http://localhost:3002/api/auth/verify-2fa-setup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/auth/verify-2fa-setup', () => {
  it('verifies a valid TOTP, stores backup codes, returns them once', async () => {
    const secret = generateTotpSecret();
    const { TOTP, Secret } = await import('otpauth');
    const totp = new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30 });
    const token = totp.generate();

    getUserMock.mockResolvedValue({ data: { user: { id: 'u1', email: 'a@b.co' } } });
    adminSelectMock.mockResolvedValue({ data: { id: 'u1', email: 'a@b.co', totp_secret: encryptSecret(secret), totp_verified_at: null } });
    adminUpdateMock.mockResolvedValue({ error: null });
    backupInsertMock.mockResolvedValue({ error: null });
    auditInsertMock.mockResolvedValue({ error: null });

    const res = await POST(req({ token }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.backupCodes)).toBe(true);
    expect(body.backupCodes).toHaveLength(8);
    expect(adminUpdateMock).toHaveBeenCalled();
    expect(backupInsertMock).toHaveBeenCalled();
  });

  it('rejects wrong TOTP', async () => {
    const secret = generateTotpSecret();
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1', email: 'a@b.co' } } });
    adminSelectMock.mockResolvedValue({ data: { id: 'u1', email: 'a@b.co', totp_secret: encryptSecret(secret), totp_verified_at: null } });
    const res = await POST(req({ token: '000000' }));
    expect(res.status).toBe(400);
  });

  it('401 when no session', async () => {
    getUserMock.mockResolvedValue({ data: { user: null } });
    const res = await POST(req({ token: '123456' }));
    expect(res.status).toBe(401);
  });
});
```

- [ ] **Step 2: Add GET handler test (for issuing secret + QR data)**

Append to the same test file:
```ts
import { GET } from '@/app/api/auth/verify-2fa-setup/route';

describe('GET /api/auth/verify-2fa-setup', () => {
  it('issues a new secret when admin has none', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1', email: 'a@b.co' } } });
    adminSelectMock.mockResolvedValue({ data: { id: 'u1', email: 'a@b.co', totp_secret: null, totp_verified_at: null } });
    adminUpdateMock.mockResolvedValue({ error: null });

    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.otpauthUri).toMatch(/^otpauth:\/\/totp\//);
    expect(typeof body.secret).toBe('string');
  });
});
```

- [ ] **Step 3: Run to confirm failure**

```bash
pnpm --filter @aip/admin test tests/unit/verify-2fa-setup.test.ts
```
Expected: FAIL.

- [ ] **Step 4: Create `packages/admin/src/app/api/auth/verify-2fa-setup/route.ts`**

```ts
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { cookies } from 'next/headers';
import { createServerClient, createServiceClient } from '@/lib/supabase/server';
import { generateTotpSecret, verifyTotp, totpUri } from '@/lib/auth/totp';
import { encryptSecret, decryptSecret } from '@/lib/auth/crypto';
import { generateBackupCodes, hashBackupCode } from '@/lib/auth/backup-codes';
import { writeAuditLog } from '@/lib/auth/audit';

export const runtime = 'nodejs';

async function getAuthedAdmin() {
  const supabase = createServerClient(cookies() as any);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const service = createServiceClient();
  const { data: admin } = await service
    .from('admins')
    .select('id, email, totp_secret, totp_verified_at')
    .eq('id', user.id)
    .single();
  if (!admin) return null;
  return { service, admin };
}

export async function GET() {
  const ctx = await getAuthedAdmin();
  if (!ctx) return NextResponse.json({ error: { code: 'unauthorized', message: 'no session' } }, { status: 401 });
  const { service, admin } = ctx;

  let secret: string;
  if (admin.totp_secret) {
    secret = decryptSecret(admin.totp_secret);
  } else {
    secret = generateTotpSecret();
    await service.from('admins').update({ totp_secret: encryptSecret(secret) }).eq('id', admin.id);
  }
  const uri = totpUri(secret, admin.email);
  return NextResponse.json({ secret, otpauthUri: uri });
}

const bodySchema = z.object({ token: z.string().regex(/^\d{6}$/) });

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: 'bad_request', message: 'invalid token' } }, { status: 400 });
  }
  const ctx = await getAuthedAdmin();
  if (!ctx) return NextResponse.json({ error: { code: 'unauthorized', message: 'no session' } }, { status: 401 });
  const { service, admin } = ctx;
  if (!admin.totp_secret) {
    return NextResponse.json({ error: { code: 'bad_state', message: 'no secret issued' } }, { status: 400 });
  }

  const secret = decryptSecret(admin.totp_secret);
  if (!verifyTotp(secret, parsed.data.token)) {
    return NextResponse.json({ error: { code: 'invalid_token', message: 'wrong code' } }, { status: 400 });
  }

  const codes = generateBackupCodes();
  const rows = await Promise.all(codes.map(async (c) => ({ admin_id: admin.id, code_hash: await hashBackupCode(c) })));
  await service.from('backup_codes').insert(rows);
  await service.from('admins').update({ totp_verified_at: new Date().toISOString() }).eq('id', admin.id);

  await writeAuditLog({
    actorId: admin.id,
    action: '2fa.setup',
    ip: req.headers.get('x-forwarded-for'),
    userAgent: req.headers.get('user-agent'),
  });

  return NextResponse.json({ backupCodes: codes });
}
```

- [ ] **Step 5: Run test to confirm pass**

```bash
pnpm --filter @aip/admin test tests/unit/verify-2fa-setup.test.ts
```
Expected: all tests pass.

- [ ] **Step 6: Create `packages/admin/src/app/(auth)/setup-2fa/page.tsx`**

```tsx
'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';

export default function Setup2FAPage() {
  const router = useRouter();
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [token, setToken] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmSaved, setConfirmSaved] = useState(false);

  useEffect(() => {
    (async () => {
      const res = await fetch('/api/auth/verify-2fa-setup');
      if (!res.ok) return setError('Could not initialize 2FA');
      const body = await res.json();
      setSecret(body.secret);
      setQrDataUrl(await QRCode.toDataURL(body.otpauthUri));
    })();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/auth/verify-2fa-setup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const body = await res.json();
    if (!res.ok) { setError(body.error?.message ?? 'Verification failed'); return; }
    setBackupCodes(body.backupCodes);
  }

  if (backupCodes) {
    return (
      <main className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Save these backup codes</CardTitle>
            <CardDescription>These will NOT be shown again. Store them somewhere safe.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="font-mono text-sm bg-muted p-3 rounded">
              {backupCodes.map((c) => <li key={c}>{c}</li>)}
            </ul>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={confirmSaved} onChange={(e) => setConfirmSaved(e.target.checked)} />
              I have saved these codes.
            </label>
            <Button disabled={!confirmSaved} onClick={() => router.push('/')} className="w-full">Continue</Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Set up two-factor authentication</CardTitle>
          <CardDescription>Scan the QR code with your authenticator app, then enter the 6-digit code.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {qrDataUrl && <img src={qrDataUrl} alt="TOTP QR" className="mx-auto" />}
          {secret && <p className="text-xs text-muted-foreground break-all">Or enter manually: <code>{secret}</code></p>}
          <form onSubmit={submit} className="space-y-4">
            <div>
              <Label htmlFor="token">6-digit code</Label>
              <Input id="token" inputMode="numeric" pattern="\d{6}" maxLength={6} value={token} onChange={(e) => setToken(e.target.value)} required />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full">Verify & continue</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
```

- [ ] **Step 7: Commit**

```bash
git add packages/admin
git commit -m "feat(admin): 2FA setup route + /setup-2fa page with QR and backup codes"
```

---

## Task 10: Login + verify-2fa routes + pages

**Files:**
- Create: `packages/admin/src/app/api/auth/verify-2fa/route.ts`
- Create: `packages/admin/src/app/api/auth/logout/route.ts`
- Create: `packages/admin/src/app/(auth)/login/page.tsx`
- Create: `packages/admin/src/app/(auth)/verify-2fa/page.tsx`
- Create: `packages/admin/tests/unit/verify-2fa.test.ts`

- [ ] **Step 1: Write failing test**

`packages/admin/tests/unit/verify-2fa.test.ts`:
```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { generateTotpSecret } from '@/lib/auth/totp';
import { encryptSecret } from '@/lib/auth/crypto';
import { hashBackupCode } from '@/lib/auth/backup-codes';

const getUserMock = vi.fn();
const adminSelectMock = vi.fn();
const adminUpdateMock = vi.fn();
const backupListMock = vi.fn();
const backupUpdateMock = vi.fn();
const auditInsertMock = vi.fn();
const cookieSet = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: () => ({ auth: { getUser: getUserMock } }),
  createServiceClient: () => ({
    from: (t: string) => {
      if (t === 'admins') return {
        select: () => ({ eq: () => ({ single: adminSelectMock }) }),
        update: () => ({ eq: adminUpdateMock }),
      };
      if (t === 'backup_codes') return {
        select: () => ({ eq: () => ({ is: () => backupListMock() }) }),
        update: () => ({ eq: backupUpdateMock }),
      };
      if (t === 'audit_log') return { insert: auditInsertMock };
      return {};
    },
  }),
}));

vi.mock('next/headers', () => ({
  cookies: () => ({ get: () => undefined, set: cookieSet, remove: () => {} }),
}));

import { POST } from '@/app/api/auth/verify-2fa/route';

beforeEach(() => {
  [getUserMock, adminSelectMock, adminUpdateMock, backupListMock, backupUpdateMock, auditInsertMock, cookieSet].forEach((m) => m.mockReset());
});

function req(body: Record<string, unknown>) {
  return new Request('http://localhost:3002/api/auth/verify-2fa', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/auth/verify-2fa', () => {
  it('accepts a valid TOTP and clears pending_totp cookie', async () => {
    const secret = generateTotpSecret();
    const { TOTP, Secret } = await import('otpauth');
    const token = new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30 }).generate();

    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValue({ data: { id: 'u1', totp_secret: encryptSecret(secret), totp_verified_at: '2026-01-01T00:00:00Z' } });
    adminUpdateMock.mockResolvedValue({ error: null });
    auditInsertMock.mockResolvedValue({ error: null });

    const res = await POST(req({ token }));
    expect(res.status).toBe(200);
  });

  it('accepts a backup code and marks it used', async () => {
    const secret = generateTotpSecret();
    const plain = 'ABCD1234';
    const hash = await hashBackupCode(plain);

    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValue({ data: { id: 'u1', totp_secret: encryptSecret(secret), totp_verified_at: '2026-01-01T00:00:00Z' } });
    backupListMock.mockResolvedValue({ data: [{ id: 'bc1', code_hash: hash }] });
    backupUpdateMock.mockResolvedValue({ error: null });
    adminUpdateMock.mockResolvedValue({ error: null });
    auditInsertMock.mockResolvedValue({ error: null });

    const res = await POST(req({ backupCode: plain }));
    expect(res.status).toBe(200);
  });

  it('rejects wrong TOTP', async () => {
    const secret = generateTotpSecret();
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValue({ data: { id: 'u1', totp_secret: encryptSecret(secret), totp_verified_at: '2026-01-01T00:00:00Z' } });
    auditInsertMock.mockResolvedValue({ error: null });
    const res = await POST(req({ token: '000000' }));
    expect(res.status).toBe(400);
  });

  it('401 with no session', async () => {
    getUserMock.mockResolvedValue({ data: { user: null } });
    const res = await POST(req({ token: '123456' }));
    expect(res.status).toBe(401);
  });
});
```

- [ ] **Step 2: Run to confirm failure**

```bash
pnpm --filter @aip/admin test tests/unit/verify-2fa.test.ts
```
Expected: FAIL.

- [ ] **Step 3: Create `packages/admin/src/app/api/auth/verify-2fa/route.ts`**

```ts
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { cookies } from 'next/headers';
import { createServerClient, createServiceClient } from '@/lib/supabase/server';
import { verifyTotp } from '@/lib/auth/totp';
import { decryptSecret } from '@/lib/auth/crypto';
import { matchBackupCode } from '@/lib/auth/backup-codes';
import { writeAuditLog } from '@/lib/auth/audit';

export const runtime = 'nodejs';

const bodySchema = z.object({
  token: z.string().regex(/^\d{6}$/).optional(),
  backupCode: z.string().regex(/^[A-Z0-9]{8}$/).optional(),
}).refine((d) => d.token || d.backupCode, 'token or backupCode required');

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: 'bad_request', message: 'invalid input' } }, { status: 400 });
  }
  const supabase = createServerClient(cookies() as any);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: { code: 'unauthorized', message: 'no session' } }, { status: 401 });

  const service = createServiceClient();
  const { data: admin } = await service
    .from('admins')
    .select('id, totp_secret, totp_verified_at')
    .eq('id', user.id)
    .single();
  if (!admin || !admin.totp_secret) {
    return NextResponse.json({ error: { code: 'bad_state', message: 'no 2fa configured' } }, { status: 400 });
  }

  const ip = req.headers.get('x-forwarded-for');
  const ua = req.headers.get('user-agent');

  if (parsed.data.token) {
    const secret = decryptSecret(admin.totp_secret);
    if (!verifyTotp(secret, parsed.data.token)) {
      await writeAuditLog({ actorId: admin.id, action: 'login.failure', ip, userAgent: ua, metadata: { reason: 'bad_totp' } });
      return NextResponse.json({ error: { code: 'invalid_token', message: 'wrong code' } }, { status: 400 });
    }
  } else if (parsed.data.backupCode) {
    const { data: codes } = await service
      .from('backup_codes')
      .select('id, code_hash')
      .eq('admin_id', admin.id)
      .is('used_at', null);
    let matchedId: string | null = null;
    for (const row of codes ?? []) {
      if (await matchBackupCode(parsed.data.backupCode, row.code_hash)) { matchedId = row.id; break; }
    }
    if (!matchedId) {
      await writeAuditLog({ actorId: admin.id, action: 'login.failure', ip, userAgent: ua, metadata: { reason: 'bad_backup' } });
      return NextResponse.json({ error: { code: 'invalid_token', message: 'wrong code' } }, { status: 400 });
    }
    await service.from('backup_codes').update({ used_at: new Date().toISOString() }).eq('id', matchedId);
    await writeAuditLog({ actorId: admin.id, action: 'backup_code.used', ip, userAgent: ua });
  }

  cookies().set('pending_totp', '', { path: '/', maxAge: 0 });
  await service.from('admins').update({ last_login_at: new Date().toISOString() }).eq('id', admin.id);
  await writeAuditLog({ actorId: admin.id, action: 'login.success', ip, userAgent: ua });

  return NextResponse.json({ ok: true, next: '/' });
}
```

- [ ] **Step 4: Run test to confirm pass**

```bash
pnpm --filter @aip/admin test tests/unit/verify-2fa.test.ts
```
Expected: all tests pass.

- [ ] **Step 5: Create `packages/admin/src/app/api/auth/logout/route.ts`**

```ts
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function POST() {
  const supabase = createServerClient(cookies() as any);
  await supabase.auth.signOut();
  cookies().set('pending_totp', '', { path: '/', maxAge: 0 });
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 6: Create `packages/admin/src/app/(auth)/login/page.tsx`**

```tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@/lib/supabase/browser';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';

export default function LoginPage() {
  const router = useRouter();
  const supabase = createBrowserClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      setError('Invalid credentials');
      setLoading(false);
      return;
    }
    document.cookie = 'pending_totp=1; path=/; SameSite=Lax';
    router.push('/verify-2fa');
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Admin Login</CardTitle>
          <CardDescription>Sign in with your admin credentials.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={loading} className="w-full">{loading ? 'Signing in…' : 'Sign in'}</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
```

- [ ] **Step 7: Create `packages/admin/src/app/(auth)/verify-2fa/page.tsx`**

```tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';

export default function Verify2FAPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'totp' | 'backup'>('totp');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const body = mode === 'totp' ? { token: value } : { backupCode: value };
    const res = await fetch('/api/auth/verify-2fa', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.error?.message ?? 'Verification failed'); return; }
    router.push(data.next ?? '/');
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Two-factor verification</CardTitle>
          <CardDescription>Enter your 6-digit authenticator code, or use a backup code.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={submit} className="space-y-4">
            <div>
              <Label htmlFor="v">{mode === 'totp' ? '6-digit code' : '8-char backup code'}</Label>
              <Input id="v" value={value} onChange={(e) => setValue(e.target.value.toUpperCase())}
                pattern={mode === 'totp' ? '\\d{6}' : '[A-Z0-9]{8}'}
                maxLength={mode === 'totp' ? 6 : 8} required />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full">Verify</Button>
          </form>
          <button type="button" className="text-sm underline"
            onClick={() => { setMode(mode === 'totp' ? 'backup' : 'totp'); setValue(''); }}>
            {mode === 'totp' ? 'Use a backup code instead' : 'Use authenticator code instead'}
          </button>
        </CardContent>
      </Card>
    </main>
  );
}
```

- [ ] **Step 8: Commit**

```bash
git add packages/admin
git commit -m "feat(admin): login + verify-2fa routes and pages (TOTP & backup codes)"
```

---

## Task 11: Dashboard layout shell

**Files:**
- Create: `packages/admin/src/app/(dashboard)/layout.tsx`
- Create: `packages/admin/src/components/dashboard/sidebar.tsx`
- Create: `packages/admin/src/components/dashboard/topbar.tsx`

- [ ] **Step 1: Create `packages/admin/src/components/dashboard/sidebar.tsx`**

```tsx
'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { LayoutDashboard, Users, Settings } from 'lucide-react';

const items = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/agents', label: 'Agents', icon: Users },
  { href: '/settings/invites', label: 'Settings', icon: Settings },
];

export function Sidebar({ role }: { role: 'super_admin' | 'admin' }) {
  const pathname = usePathname();
  return (
    <aside className="w-56 border-r bg-card p-4">
      <div className="mb-6 text-lg font-semibold">AIP Admin</div>
      <nav className="space-y-1">
        {items
          .filter((i) => i.href !== '/settings/invites' || role === 'super_admin')
          .map((i) => (
            <Link key={i.href} href={i.href}
              className={cn(
                'flex items-center gap-2 rounded px-3 py-2 text-sm hover:bg-accent',
                pathname === i.href && 'bg-accent',
              )}>
              <i.icon className="h-4 w-4" />{i.label}
            </Link>
          ))}
      </nav>
    </aside>
  );
}
```

- [ ] **Step 2: Create `packages/admin/src/components/dashboard/topbar.tsx`**

```tsx
'use client';
import { Button } from '@/components/ui/button';

export function Topbar({ email }: { email: string }) {
  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  }
  return (
    <header className="flex items-center justify-between border-b bg-card px-6 py-3">
      <div className="text-sm text-muted-foreground">Signed in as {email}</div>
      <Button variant="outline" size="sm" onClick={logout}>Sign out</Button>
    </header>
  );
}
```

- [ ] **Step 3: Create `packages/admin/src/app/(dashboard)/layout.tsx`**

```tsx
import { redirect } from 'next/navigation';
import { getCurrentAdmin } from '@/lib/auth/session';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Topbar } from '@/components/dashboard/topbar';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect('/login');
  if (!admin.totpVerifiedAt) redirect('/setup-2fa');
  if (admin.pendingTotp) redirect('/verify-2fa');

  return (
    <div className="flex min-h-screen">
      <Sidebar role={admin.role} />
      <div className="flex-1">
        <Topbar email={admin.email} />
        <main className="p-6">{children}</main>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Build to verify compile**

```bash
pnpm --filter @aip/admin typecheck
```
Expected: exits 0.

- [ ] **Step 5: Commit**

```bash
git add packages/admin
git commit -m "feat(admin): dashboard layout shell with sidebar and topbar"
```

---

## Task 12: Protocol Overview page (`/`)

**Files:**
- Create: `packages/admin/src/app/(dashboard)/page.tsx`
- Create: `packages/admin/src/components/dashboard/stat-card.tsx`
- Create: `packages/admin/src/components/providers/query-provider.tsx`
- Modify: `packages/admin/src/app/layout.tsx` (wrap in QueryProvider)

- [ ] **Step 1: Create `packages/admin/src/components/providers/query-provider.tsx`**

```tsx
'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } }));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
```

- [ ] **Step 2: Wrap root layout with provider**

Replace the body section of `packages/admin/src/app/layout.tsx`:
```tsx
import type { Metadata } from 'next';
import './globals.css';
import { QueryProvider } from '@/components/providers/query-provider';

export const metadata: Metadata = { title: 'AIP Admin', description: 'AIP Protocol Admin Dashboard' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
```

- [ ] **Step 3: Create `packages/admin/src/components/dashboard/stat-card.tsx`**

```tsx
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function StatCard({ title, value, description, loading }: {
  title: string;
  value?: string | number;
  description?: string;
  loading?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? <Skeleton className="h-8 w-24" /> : <div className="text-3xl font-semibold">{value}</div>}
        {description && <CardDescription className="mt-1">{description}</CardDescription>}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 4: Create `packages/admin/src/app/(dashboard)/page.tsx`**

```tsx
'use client';
import { useQuery } from '@tanstack/react-query';
import { StatCard } from '@/components/dashboard/stat-card';
import type { ProtocolStats } from '@/lib/chain/stats';

async function fetchStats(): Promise<ProtocolStats> {
  const res = await fetch('/api/admin/stats');
  if (!res.ok) throw new Error('failed');
  return res.json();
}

export default function OverviewPage() {
  const { data, isLoading } = useQuery({ queryKey: ['stats'], queryFn: fetchStats });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Protocol Overview</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Agents" value={data?.totalAgents} loading={isLoading} />
        <StatCard title="KYC Approved" value={data?.kyc.approved} loading={isLoading} />
        <StatCard title="Endorsements" value={data?.endorsements} loading={isLoading} />
        <StatCard title="Fees (wei)" value={data?.feesCollectedWei} loading={isLoading} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <StatCard title="KYC Rejected" value={data?.kyc.rejected} loading={isLoading} />
        <StatCard title="KYC Pending" value={data?.kyc.pending} loading={isLoading} />
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Create proxy route `packages/admin/src/app/api/admin/stats/route.ts`**

```ts
import { NextResponse } from 'next/server';
import { getCurrentAdmin } from '@/lib/auth/session';
import { getProtocolStats } from '@/lib/chain/stats';

export const runtime = 'nodejs';

export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin || !admin.totpVerifiedAt || admin.pendingTotp) {
    return NextResponse.json({ error: { code: 'unauthorized', message: 'not authorized' } }, { status: 401 });
  }
  try {
    return NextResponse.json(await getProtocolStats());
  } catch (e) {
    return NextResponse.json({ error: { code: 'upstream_error', message: 'stats unavailable' } }, { status: 503 });
  }
}
```

- [ ] **Step 6: Typecheck and build**

```bash
pnpm --filter @aip/admin typecheck
pnpm --filter @aip/admin build
```
Expected: both exit 0.

- [ ] **Step 7: Commit**

```bash
git add packages/admin
git commit -m "feat(admin): Protocol Overview page with stat cards and stats proxy"
```

---

## Task 13: Agents table page (`/agents`)

**Files:**
- Create: `packages/admin/src/app/(dashboard)/agents/page.tsx`
- Create: `packages/admin/src/app/api/admin/agents/route.ts`

- [ ] **Step 1: Create proxy route `packages/admin/src/app/api/admin/agents/route.ts`**

```ts
import { NextResponse } from 'next/server';
import { getCurrentAdmin } from '@/lib/auth/session';
import { listAgents } from '@/lib/chain/agents';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const admin = await getCurrentAdmin();
  if (!admin || !admin.totpVerifiedAt || admin.pendingTotp) {
    return NextResponse.json({ error: { code: 'unauthorized', message: 'not authorized' } }, { status: 401 });
  }
  const url = new URL(req.url);
  const page = Math.max(1, Number(url.searchParams.get('page') ?? '1'));
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') ?? '25')));
  const query = url.searchParams.get('q') ?? undefined;
  try {
    return NextResponse.json(await listAgents({ page, pageSize, query }));
  } catch {
    return NextResponse.json({ error: { code: 'upstream_error', message: 'agents unavailable' } }, { status: 503 });
  }
}
```

- [ ] **Step 2: Create `packages/admin/src/app/(dashboard)/agents/page.tsx`**

```tsx
'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import type { ListAgentsResult } from '@/lib/chain/agents';

export default function AgentsPage() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const pageSize = 25;

  const { data, isLoading } = useQuery<ListAgentsResult>({
    queryKey: ['agents', page, q],
    queryFn: async () => {
      const url = new URL('/api/admin/agents', window.location.origin);
      url.searchParams.set('page', String(page));
      url.searchParams.set('pageSize', String(pageSize));
      if (q) url.searchParams.set('q', q);
      const res = await fetch(url.toString());
      if (!res.ok) throw new Error('failed');
      return res.json();
    },
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Agents</CardTitle>
        <div className="flex gap-2">
          <Input placeholder="Search DID or owner…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} className="w-64" />
        </div>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>DID</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>KYC</TableHead>
              <TableHead>Reputation</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Registered</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && Array.from({ length: 5 }).map((_, i) => (
              <TableRow key={i}><TableCell colSpan={6}><Skeleton className="h-6 w-full" /></TableCell></TableRow>
            ))}
            {!isLoading && (data?.rows ?? []).map((a) => (
              <TableRow key={a.did} className="cursor-pointer">
                <TableCell><Link href={`/agents/${encodeURIComponent(a.did)}`} className="underline">{a.did}</Link></TableCell>
                <TableCell className="font-mono text-xs">{a.owner}</TableCell>
                <TableCell>{a.kycScore}</TableCell>
                <TableCell>{a.reputation}</TableCell>
                <TableCell><Badge variant={a.status === 'active' ? 'default' : 'secondary'}>{a.status}</Badge></TableCell>
                <TableCell>{new Date(a.registeredAt).toLocaleDateString()}</TableCell>
              </TableRow>
            ))}
            {!isLoading && (data?.rows ?? []).length === 0 && (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">No agents found</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
        <div className="flex items-center justify-between pt-4 text-sm">
          <div className="text-muted-foreground">Page {page} of {totalPages}</div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 3: Typecheck**

```bash
pnpm --filter @aip/admin typecheck
```
Expected: exits 0.

- [ ] **Step 4: Commit**

```bash
git add packages/admin
git commit -m "feat(admin): agents table page with pagination and search"
```

---

## Task 14: Agent detail page (`/agents/[did]`)

**Files:**
- Create: `packages/admin/src/app/(dashboard)/agents/[did]/page.tsx`
- Create: `packages/admin/src/app/api/admin/agents/[did]/route.ts`

- [ ] **Step 1: Create proxy route**

`packages/admin/src/app/api/admin/agents/[did]/route.ts`:
```ts
import { NextResponse } from 'next/server';
import { getCurrentAdmin } from '@/lib/auth/session';
import { getAgentByDid } from '@/lib/chain/agents';

export const runtime = 'nodejs';

export async function GET(_req: Request, { params }: { params: { did: string } }) {
  const admin = await getCurrentAdmin();
  if (!admin || !admin.totpVerifiedAt || admin.pendingTotp) {
    return NextResponse.json({ error: { code: 'unauthorized', message: 'not authorized' } }, { status: 401 });
  }
  const agent = await getAgentByDid(decodeURIComponent(params.did));
  if (!agent) return NextResponse.json({ error: { code: 'not_found', message: 'no such agent' } }, { status: 404 });
  return NextResponse.json(agent);
}
```

- [ ] **Step 2: Create detail page**

`packages/admin/src/app/(dashboard)/agents/[did]/page.tsx`:
```tsx
'use client';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import type { Agent } from '@/lib/chain/agents';

export default function AgentDetailPage() {
  const params = useParams<{ did: string }>();
  const did = decodeURIComponent(params.did);
  const { data, isLoading, error } = useQuery<Agent>({
    queryKey: ['agent', did],
    queryFn: async () => {
      const res = await fetch(`/api/admin/agents/${encodeURIComponent(did)}`);
      if (!res.ok) throw new Error('failed');
      return res.json();
    },
  });

  if (error) return <p className="text-destructive">Agent not found.</p>;

  return (
    <Card>
      <CardHeader><CardTitle>{isLoading ? <Skeleton className="h-6 w-64" /> : data?.did}</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-2 gap-4 text-sm">
        <div><span className="text-muted-foreground">Owner:</span> <span className="font-mono">{isLoading ? '…' : data?.owner}</span></div>
        <div><span className="text-muted-foreground">KYC Score:</span> {isLoading ? '…' : data?.kycScore}</div>
        <div><span className="text-muted-foreground">Reputation:</span> {isLoading ? '…' : data?.reputation}</div>
        <div><span className="text-muted-foreground">Status:</span> {isLoading ? '…' : <Badge>{data?.status}</Badge>}</div>
        <div className="col-span-2"><span className="text-muted-foreground">Registered:</span> {isLoading ? '…' : data && new Date(data.registeredAt).toLocaleString()}</div>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 3: Typecheck**

```bash
pnpm --filter @aip/admin typecheck
```
Expected: exits 0.

- [ ] **Step 4: Commit**

```bash
git add packages/admin
git commit -m "feat(admin): agent detail page (read-only)"
```

---

## Task 15: Super-admin invite management (`/settings/invites`)

**Files:**
- Create: `packages/admin/src/app/api/admin/invites/route.ts`
- Create: `packages/admin/src/app/(dashboard)/settings/invites/page.tsx`
- Create: `packages/admin/tests/unit/admin-routes.test.ts`

- [ ] **Step 1: Write failing test**

`packages/admin/tests/unit/admin-routes.test.ts`:
```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const getUserMock = vi.fn();
const adminSelectMock = vi.fn();
const invitesInsertMock = vi.fn();
const invitesSelectMock = vi.fn();
const auditInsertMock = vi.fn();
const adminsListMock = vi.fn();
const adminsDeleteMock = vi.fn();
const adminsDeleteAuthMock = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: () => ({ auth: { getUser: getUserMock } }),
  createServiceClient: () => ({
    auth: { admin: { deleteUser: adminsDeleteAuthMock } },
    from: (t: string) => {
      if (t === 'admins') return {
        select: (_c?: string, _o?: unknown) => ({
          eq: () => ({ single: adminSelectMock }),
          order: () => adminsListMock(),
        }),
        delete: () => ({ eq: adminsDeleteMock }),
      };
      if (t === 'invite_codes') return { insert: invitesInsertMock, select: () => ({ order: () => invitesSelectMock() }) };
      if (t === 'audit_log') return { insert: auditInsertMock };
      return {};
    },
  }),
}));

vi.mock('next/headers', () => ({ cookies: () => ({ get: () => undefined, set: () => {}, remove: () => {} }) }));

import { POST as invitePost, GET as inviteGet } from '@/app/api/admin/invites/route';
import { GET as adminsGet, DELETE as adminsDelete } from '@/app/api/admin/admins/route';

beforeEach(() => {
  [getUserMock, adminSelectMock, invitesInsertMock, invitesSelectMock, auditInsertMock, adminsListMock, adminsDeleteMock, adminsDeleteAuthMock]
    .forEach((m) => m.mockReset());
});

describe('admin invites routes', () => {
  it('POST rejects non-super-admin', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValue({ data: { id: 'u1', email: 'a@b.co', role: 'admin', totp_verified_at: '2026-01-01' } });
    const res = await invitePost(new Request('http://localhost/api/admin/invites', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role: 'admin' }),
    }));
    expect(res.status).toBe(403);
  });

  it('POST creates invite for super_admin', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValue({ data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' } });
    invitesInsertMock.mockResolvedValue({ error: null });
    auditInsertMock.mockResolvedValue({ error: null });
    const res = await invitePost(new Request('http://localhost/api/admin/invites', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role: 'admin' }),
    }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.code).toMatch(/^[A-Z2-7]{16}$/);
  });

  it('GET lists invites for super_admin', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValue({ data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' } });
    invitesSelectMock.mockResolvedValue({ data: [{ code: 'X', role: 'admin' }] });
    const res = await inviteGet();
    expect(res.status).toBe(200);
  });
});

describe('admin admins routes', () => {
  it('DELETE removes admin and auth user', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValue({ data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' } });
    adminsDeleteMock.mockResolvedValue({ error: null });
    adminsDeleteAuthMock.mockResolvedValue({ error: null });
    auditInsertMock.mockResolvedValue({ error: null });
    const res = await adminsDelete(new Request('http://localhost/api/admin/admins?id=u2', { method: 'DELETE' }));
    expect(res.status).toBe(200);
    expect(adminsDeleteAuthMock).toHaveBeenCalledWith('u2');
  });

  it('DELETE refuses self-delete', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValue({ data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' } });
    const res = await adminsDelete(new Request('http://localhost/api/admin/admins?id=u1', { method: 'DELETE' }));
    expect(res.status).toBe(400);
  });

  it('GET lists admins for super_admin', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValue({ data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' } });
    adminsListMock.mockResolvedValue({ data: [{ id: 'u1', email: 'a@b.co', role: 'super_admin' }] });
    const res = await adminsGet();
    expect(res.status).toBe(200);
  });
});
```

- [ ] **Step 2: Run to confirm failure**

```bash
pnpm --filter @aip/admin test tests/unit/admin-routes.test.ts
```
Expected: FAIL.

- [ ] **Step 3: Create `packages/admin/src/app/api/admin/invites/route.ts`**

```ts
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { createServiceClient } from '@/lib/supabase/server';
import { getCurrentAdmin } from '@/lib/auth/session';
import { writeAuditLog } from '@/lib/auth/audit';

export const runtime = 'nodejs';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function generateCode(): string {
  const bytes = randomBytes(16);
  let s = '';
  for (let i = 0; i < 16; i++) s += BASE32[bytes[i] % 32];
  return s;
}

async function requireSuper() {
  const a = await getCurrentAdmin();
  if (!a || !a.totpVerifiedAt || a.pendingTotp) return null;
  if (a.role !== 'super_admin') return 'forbidden' as const;
  return a;
}

export async function GET() {
  const a = await requireSuper();
  if (!a) return NextResponse.json({ error: { code: 'unauthorized', message: 'not authorized' } }, { status: 401 });
  if (a === 'forbidden') return NextResponse.json({ error: { code: 'forbidden', message: 'super_admin only' } }, { status: 403 });
  const service = createServiceClient();
  const { data } = await service.from('invite_codes').select('code, role, created_at, expires_at, redeemed_at, redeemed_by').order('created_at', { ascending: false });
  return NextResponse.json({ rows: data ?? [] });
}

const bodySchema = z.object({ role: z.enum(['super_admin', 'admin']) });

export async function POST(req: Request) {
  const a = await requireSuper();
  if (!a) return NextResponse.json({ error: { code: 'unauthorized', message: 'not authorized' } }, { status: 401 });
  if (a === 'forbidden') return NextResponse.json({ error: { code: 'forbidden', message: 'super_admin only' } }, { status: 403 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: { code: 'bad_request', message: 'invalid body' } }, { status: 400 });

  const code = generateCode();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const service = createServiceClient();
  const { error } = await service.from('invite_codes').insert({
    code, role: parsed.data.role, created_by: a.userId, expires_at: expiresAt,
  });
  if (error) return NextResponse.json({ error: { code: 'db_error', message: 'insert failed' } }, { status: 500 });

  await writeAuditLog({
    actorId: a.userId, action: 'invite.created', metadata: { code, role: parsed.data.role },
    ip: req.headers.get('x-forwarded-for'), userAgent: req.headers.get('user-agent'),
  });

  return NextResponse.json({ code, role: parsed.data.role, expiresAt });
}
```

- [ ] **Step 4: Create `packages/admin/src/app/(dashboard)/settings/invites/page.tsx`**

```tsx
'use client';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

type Row = { code: string; role: 'super_admin' | 'admin'; created_at: string; expires_at: string; redeemed_at: string | null };

export default function InvitesPage() {
  const qc = useQueryClient();
  const [role, setRole] = useState<'admin' | 'super_admin'>('admin');
  const [lastCode, setLastCode] = useState<string | null>(null);

  const { data, isLoading } = useQuery<{ rows: Row[] }>({
    queryKey: ['invites'],
    queryFn: async () => {
      const res = await fetch('/api/admin/invites');
      if (!res.ok) throw new Error('failed');
      return res.json();
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/admin/invites', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role }),
      });
      if (!res.ok) throw new Error('failed');
      return res.json();
    },
    onSuccess: (body) => {
      setLastCode(body.code);
      qc.invalidateQueries({ queryKey: ['invites'] });
    },
  });

  const inviteUrl = (c: string) => `${window.location.origin}/invite?code=${c}`;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Generate invite</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2 items-center">
            <select value={role} onChange={(e) => setRole(e.target.value as any)} className="border rounded px-2 py-1 bg-background">
              <option value="admin">admin</option>
              <option value="super_admin">super_admin</option>
            </select>
            <Button onClick={() => create.mutate()} disabled={create.isPending}>Generate</Button>
          </div>
          {lastCode && (
            <div className="rounded bg-muted p-3 text-sm">
              <div>New invite link:</div>
              <code className="break-all">{inviteUrl(lastCode)}</code>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>All invites</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <TableRow><TableCell colSpan={5}>Loading…</TableCell></TableRow>}
              {(data?.rows ?? []).map((r) => (
                <TableRow key={r.code}>
                  <TableCell className="font-mono text-xs">{r.code}</TableCell>
                  <TableCell><Badge>{r.role}</Badge></TableCell>
                  <TableCell>{new Date(r.created_at).toLocaleDateString()}</TableCell>
                  <TableCell>{new Date(r.expires_at).toLocaleDateString()}</TableCell>
                  <TableCell>
                    {r.redeemed_at ? <Badge variant="secondary">redeemed</Badge>
                      : new Date(r.expires_at) < new Date() ? <Badge variant="destructive">expired</Badge>
                      : <Badge>active</Badge>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
```

- [ ] **Step 5: Run test to confirm invites routes pass**

Hold off running the full test until Task 16 creates the `admins` route. Skip admins tests for now:
```bash
pnpm --filter @aip/admin test tests/unit/admin-routes.test.ts -t 'admin invites routes'
```
Expected: invites tests pass; admins tests fail (expected — Task 16 will fix).

- [ ] **Step 6: Commit**

```bash
git add packages/admin
git commit -m "feat(admin): invite management (super-admin) — API route + UI"
```

---

## Task 16: Super-admin admin management (`/settings/admins`)

**Files:**
- Create: `packages/admin/src/app/api/admin/admins/route.ts`
- Create: `packages/admin/src/app/(dashboard)/settings/admins/page.tsx`
- Modify: `packages/admin/src/components/dashboard/sidebar.tsx` (add Admins link)

- [ ] **Step 1: Create `packages/admin/src/app/api/admin/admins/route.ts`**

```ts
import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getCurrentAdmin } from '@/lib/auth/session';
import { writeAuditLog } from '@/lib/auth/audit';

export const runtime = 'nodejs';

async function requireSuper() {
  const a = await getCurrentAdmin();
  if (!a || !a.totpVerifiedAt || a.pendingTotp) return null;
  if (a.role !== 'super_admin') return 'forbidden' as const;
  return a;
}

export async function GET() {
  const a = await requireSuper();
  if (!a) return NextResponse.json({ error: { code: 'unauthorized', message: 'not authorized' } }, { status: 401 });
  if (a === 'forbidden') return NextResponse.json({ error: { code: 'forbidden', message: 'super_admin only' } }, { status: 403 });
  const service = createServiceClient();
  const { data } = await service.from('admins').select('id, email, role, created_at, last_login_at').order('created_at', { ascending: false });
  return NextResponse.json({ rows: data ?? [] });
}

export async function DELETE(req: Request) {
  const a = await requireSuper();
  if (!a) return NextResponse.json({ error: { code: 'unauthorized', message: 'not authorized' } }, { status: 401 });
  if (a === 'forbidden') return NextResponse.json({ error: { code: 'forbidden', message: 'super_admin only' } }, { status: 403 });
  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  if (!id) return NextResponse.json({ error: { code: 'bad_request', message: 'id required' } }, { status: 400 });
  if (id === a.userId) return NextResponse.json({ error: { code: 'forbidden', message: 'cannot self-delete' } }, { status: 400 });

  const service = createServiceClient();
  const { error: rowErr } = await service.from('admins').delete().eq('id', id);
  if (rowErr) return NextResponse.json({ error: { code: 'db_error', message: 'delete failed' } }, { status: 500 });
  await service.auth.admin.deleteUser(id);
  await writeAuditLog({
    actorId: a.userId, action: 'admin.removed', targetId: id,
    ip: req.headers.get('x-forwarded-for'), userAgent: req.headers.get('user-agent'),
  });
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Create UI page**

`packages/admin/src/app/(dashboard)/settings/admins/page.tsx`:
```tsx
'use client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

type Row = { id: string; email: string; role: 'super_admin' | 'admin'; created_at: string; last_login_at: string | null };

export default function AdminsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<{ rows: Row[] }>({
    queryKey: ['admins'],
    queryFn: async () => {
      const res = await fetch('/api/admin/admins');
      if (!res.ok) throw new Error('failed');
      return res.json();
    },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/admin/admins?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('failed');
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admins'] }),
  });

  return (
    <Card>
      <CardHeader><CardTitle>Admins</CardTitle></CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Created</TableHead>
              <TableHead>Last login</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <TableRow><TableCell colSpan={5}>Loading…</TableCell></TableRow>}
            {(data?.rows ?? []).map((r) => (
              <TableRow key={r.id}>
                <TableCell>{r.email}</TableCell>
                <TableCell><Badge>{r.role}</Badge></TableCell>
                <TableCell>{new Date(r.created_at).toLocaleDateString()}</TableCell>
                <TableCell>{r.last_login_at ? new Date(r.last_login_at).toLocaleString() : '—'}</TableCell>
                <TableCell><Button variant="destructive" size="sm" onClick={() => remove.mutate(r.id)}>Remove</Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 3: Add Admins link to sidebar**

Edit `packages/admin/src/components/dashboard/sidebar.tsx` — replace the `items` array with:
```tsx
const items = [
  { href: '/', label: 'Overview', icon: LayoutDashboard, superOnly: false },
  { href: '/agents', label: 'Agents', icon: Users, superOnly: false },
  { href: '/settings/invites', label: 'Invites', icon: Settings, superOnly: true },
  { href: '/settings/admins', label: 'Admins', icon: Users, superOnly: true },
];
```
And update the filter:
```tsx
{items
  .filter((i) => !i.superOnly || role === 'super_admin')
```

- [ ] **Step 4: Run full admin-routes test**

```bash
pnpm --filter @aip/admin test tests/unit/admin-routes.test.ts
```
Expected: all tests pass.

- [ ] **Step 5: Run full suite**

```bash
pnpm --filter @aip/admin test
```
Expected: all unit tests pass.

- [ ] **Step 6: Commit**

```bash
git add packages/admin
git commit -m "feat(admin): admin management (super-admin) — API route + UI + sidebar link"
```

---

## Task 17: End-to-end Playwright smoke test

**Files:**
- Create: `packages/admin/playwright.config.ts`
- Create: `packages/admin/tests/e2e/onboarding.spec.ts`
- Create: `packages/admin/tests/e2e/fixtures.ts`

- [ ] **Step 1: Create `packages/admin/playwright.config.ts`**

```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:3002', trace: 'retain-on-failure' },
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:3002',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
```

- [ ] **Step 2: Install Playwright browsers**

```bash
cd packages/admin && pnpm exec playwright install chromium
```
Expected: chromium downloads successfully.

- [ ] **Step 3: Create seed fixture**

`packages/admin/tests/e2e/fixtures.ts`:
```ts
import { createClient } from '@supabase/supabase-js';

export async function seedBootstrapState() {
  const service = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
  // Wipe state
  await service.from('audit_log').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await service.from('backup_codes').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await service.from('invite_codes').delete().neq('code', '');
  const { data: admins } = await service.from('admins').select('id');
  for (const a of admins ?? []) {
    await service.auth.admin.deleteUser(a.id);
    await service.from('admins').delete().eq('id', a.id);
  }
}
```

- [ ] **Step 4: Create E2E test**

`packages/admin/tests/e2e/onboarding.spec.ts`:
```ts
import { test, expect } from '@playwright/test';
import { seedBootstrapState } from './fixtures';
import { TOTP, Secret } from 'otpauth';

test.beforeAll(async () => {
  await seedBootstrapState();
});

test('bootstrap → setup 2FA → login → dashboard', async ({ page, context }) => {
  const bootstrap = process.env.BOOTSTRAP_INVITE_CODE!;
  // Accept invite (bootstrap)
  await page.goto(`/invite?code=${bootstrap}`);
  await page.getByLabel('Email').fill('founder@aip.test');
  await page.getByLabel(/Password/).fill('superStrongPassword!23');
  await page.getByRole('button', { name: /Create account/ }).click();

  // Setup 2FA — need to read the secret from the page
  await expect(page).toHaveURL(/setup-2fa/);
  const secretText = await page.locator('code').first().innerText();
  const totp = new TOTP({ secret: Secret.fromBase32(secretText.trim()), digits: 6, period: 30 });
  await page.getByLabel('6-digit code').fill(totp.generate());
  await page.getByRole('button', { name: /Verify/ }).click();

  // Backup codes screen
  await expect(page.getByText(/Save these backup codes/)).toBeVisible();
  await page.getByLabel(/I have saved these codes/).check();
  await page.getByRole('button', { name: /Continue/ }).click();

  // Dashboard
  await expect(page).toHaveURL('/');
  await expect(page.getByText('Protocol Overview')).toBeVisible();

  // Logout
  await page.getByRole('button', { name: /Sign out/ }).click();
  await expect(page).toHaveURL(/login/);

  // Log back in
  await page.getByLabel('Email').fill('founder@aip.test');
  await page.getByLabel('Password').fill('superStrongPassword!23');
  await page.getByRole('button', { name: /Sign in/ }).click();
  await expect(page).toHaveURL(/verify-2fa/);
  await page.getByLabel('6-digit code').fill(totp.generate());
  await page.getByRole('button', { name: /Verify/ }).click();
  await expect(page).toHaveURL('/');
});
```

- [ ] **Step 5: Run E2E test**

Start Supabase locally or point env at a disposable Supabase project, set `BOOTSTRAP_INVITE_CODE`, then:
```bash
pnpm --filter @aip/admin test:e2e
```
Expected: the test passes. If the @aip/api service is not running, stat/agents calls from the dashboard will show a 503 card — this does not fail the test (the test does not assert on stat values).

- [ ] **Step 6: Commit**

```bash
git add packages/admin
git commit -m "test(admin): Playwright E2E for invite→2FA→login flow"
```

---

## Self-Review

**Spec coverage check:**
- §1 Purpose → Tasks 12 (Overview) + 13–14 (Agents) cover analytics; shell covered by Tasks 1–11.
- §2.1 Placement → Task 1.
- §2.2 Stack → Task 1 (deps) + Task 2 (shadcn) + Task 12 (TanStack) + Task 9 (qrcode) + Task 6 (otpauth/bcrypt).
- §2.3 Units → `lib/auth` (Task 6), `lib/chain` (Task 5), middleware (Task 7).
- §3 Data model → Task 3 (all five migrations including RLS).
- §4.1 Accept invite → Task 8.
- §4.2 Bootstrap → Task 8 (tested "accepts bootstrap" and "rejects bootstrap when admins exist").
- §4.3 2FA setup → Task 9.
- §4.4 Login → Task 10 (login page) + Task 10 (verify-2fa route for TOTP/backup).
- §4.5 Middleware gate → Task 7.
- §4.6 Recovery → Task 16 (admin removal page is the re-invite mechanism).
- §5 Route map → matches Tasks 1, 8, 9, 10, 11, 12, 13, 14, 15, 16.
- §6 Dashboard views → Tasks 12, 13, 14.
- §7 UI & components → Task 2.
- §8 Error handling → typed `{ error: { code, message } }` used in every route handler; form-level error state in every page.
- §9 Testing → unit tests in Tasks 4, 5, 6, 7, 8, 9, 10, 15; E2E in Task 17.
- §10 Env → `.env.example` in Task 1.
- §11 Deployment → handled by standard Next + Supabase flow; out of scope for code tasks.

**Rate-limiting note (§8):** the spec mentions 5 failures per IP per 15 min and 10 verify attempts per admin per 10 min. This is not implemented as a task in v1 — it's mentioned in the plan's Self-Review as a known gap. A follow-up task after this plan should add it via Next middleware + Redis or a Supabase rate-limit table. I'm flagging it here rather than inserting into the middle of the plan because it's cross-cutting and ideally uses the existing `ioredis` already in the monorepo (`packages/api`). Recommend adding as Task 18 in a follow-up.

**Placeholder scan:** none. All file contents, commands, and expected outputs are concrete.

**Type consistency:** `Agent`, `ListAgentsResult`, `ProtocolStats`, `AdminSession`, `AuditAction` are defined once and referenced consistently across tasks. `totp_verified_at`, `redeemed_at`, `totp_secret` column names are identical in migrations, route handlers, and tests.

---

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-04-17-admin-dashboard.md`. Two execution options:

**1. Subagent-Driven (recommended)** — I dispatch a fresh subagent per task, review between tasks, fast iteration.

**2. Inline Execution** — Execute tasks in this session using executing-plans, batch execution with checkpoints.

Which approach?
