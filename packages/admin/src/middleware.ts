import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient, createServiceClient } from '@/lib/supabase/server';

// Paths that bypass the auth gate entirely
const AUTH_PATHS = ['/login', '/invite', '/setup-2fa', '/verify-2fa'];

export async function middleware(req: NextRequest): Promise<NextResponse> {
  const { pathname } = req.nextUrl;

  // Bypass: auth UI pages, Next.js internals, static assets, API auth routes
  if (
    AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/')) ||
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/static/')
  ) {
    return NextResponse.next();
  }

  // Build the SSR Supabase client with the canonical getAll/set adapter so
  // token-refresh cookies propagate on the response.
  let response = NextResponse.next({ request: req });

  const supabase = createServerClient({
    getAll: () =>
      req.cookies.getAll().map((c) => ({ name: c.name, value: c.value })),
    set: (name, value, options) => {
      req.cookies.set({ name, value, ...options });
      response = NextResponse.next({ request: req });
      response.cookies.set({ name, value, ...options });
    },
  });

  // 1. Check authentication
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(new URL('/login', req.url));
  }

  // 2. Read admins row via service client (anon-role read blocked by RLS after
  //    migration 0006 dropped admins_self_read to prevent totp_secret leakage).
  const svc = createServiceClient();
  const { data: admin } = await svc
    .from('admins')
    .select('totp_verified_at')
    .eq('id', user.id)
    .single();

  // 3. Enforce 2FA setup
  if (!admin?.totp_verified_at) {
    return NextResponse.redirect(new URL('/setup-2fa', req.url));
  }

  // 4. Enforce 2FA verification when a TOTP challenge is in flight
  if (req.cookies.get('pending_totp')?.value === '1') {
    return NextResponse.redirect(new URL('/verify-2fa', req.url));
  }

  // Fully authenticated — return response so any refreshed session cookies
  // are forwarded to the browser.
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};

// Supabase SSR touches Node-only APIs; stick to the nodejs runtime.
export const runtime = 'nodejs';
