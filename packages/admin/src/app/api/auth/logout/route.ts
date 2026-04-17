import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

import { createServerClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// ── Helpers ──────────────────────────────────────────────────────────────────

function errJson(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}

/**
 * Same-origin check for state-changing requests. Absent Origin is allowed
 * (non-browser callers, tests). Present Origin must match Host.
 */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  const host = req.headers.get('host');
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// ── POST ──────────────────────────────────────────────────────────────────────

export async function POST(req: Request) {
  // 1. Same-origin CSRF guard (D5)
  if (!sameOrigin(req)) {
    return errJson('forbidden', 'Cross-origin request rejected', 403);
  }

  // 2. Sign out (D4: use SupabaseCookieStore duck-type pattern)
  const cookieStore = cookies();
  const ssr = createServerClient(cookieStore);
  await ssr.auth.signOut();

  // 3. Clear pending_totp cookie
  cookieStore.set('pending_totp', '', { path: '/', maxAge: 0 });

  return NextResponse.json({ ok: true });
}
