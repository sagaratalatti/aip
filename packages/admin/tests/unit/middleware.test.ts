import { describe, it, expect, vi, beforeEach } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const getUserMock = vi.fn();
const selectMock = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: () => ({ auth: { getUser: getUserMock } }),
  createServiceClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ single: selectMock }) }) }),
  }),
}));

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeRequest(url: string, cookies: Record<string, string> = {}) {
  const fullUrl = `http://localhost:3002${url}`;
  const cookieMap = new Map(Object.entries(cookies));

  // Build a plain object that satisfies the NextRequest surface used in middleware.
  // We cannot use `new Request()` because `.url` is a read-only getter.
  const fakeReq = {
    url: fullUrl,
    nextUrl: new URL(fullUrl),
    cookies: {
      getAll: () => [...cookieMap.entries()].map(([name, value]) => ({ name, value })),
      get: (name: string) =>
        cookieMap.has(name) ? { name, value: cookieMap.get(name)! } : undefined,
      set: (opts: { name: string; value: string } | string) => {
        const name = typeof opts === 'string' ? opts : opts.name;
        const value = typeof opts === 'string' ? '' : opts.value;
        cookieMap.set(name, value);
      },
    },
  };

  return fakeReq as unknown as import('next/server').NextRequest;
}

// Import after mocks are set up
const { middleware } = await import('@/middleware');

// ─── Tests ───────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
});

describe('middleware', () => {
  it('redirects unauthenticated users to /login', async () => {
    getUserMock.mockResolvedValue({ data: { user: null } });

    const req = makeRequest('/dashboard');
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toMatch('/login');
  });

  it('redirects authenticated admin with totp_verified_at=null to /setup-2fa', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    selectMock.mockResolvedValue({ data: { totp_verified_at: null } });

    const req = makeRequest('/dashboard');
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toMatch('/setup-2fa');
  });

  it('redirects authenticated admin with pending_totp cookie to /verify-2fa', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    selectMock.mockResolvedValue({ data: { totp_verified_at: '2026-01-01T00:00:00Z' } });

    const req = makeRequest('/dashboard', { pending_totp: '1' });
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toMatch('/verify-2fa');
  });

  it('allows through fully authenticated admin with no pending_totp', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    selectMock.mockResolvedValue({ data: { totp_verified_at: '2026-01-01T00:00:00Z' } });

    const req = makeRequest('/dashboard');
    const res = await middleware(req);

    expect(res.status).toBe(200);
  });

  it('bypasses auth check for AUTH_PATHS like /login', async () => {
    getUserMock.mockResolvedValue({ data: { user: null } });

    const req = makeRequest('/login');
    const res = await middleware(req);

    // Should not redirect — status 200 (NextResponse.next())
    expect(res.status).toBe(200);
    // getUserMock should NOT have been called
    expect(getUserMock).not.toHaveBeenCalled();
  });
});
