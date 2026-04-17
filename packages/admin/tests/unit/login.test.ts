import { describe, it, expect, vi, beforeEach } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const signInMock = vi.fn();
const auditInsertMock = vi.fn();
const cookieSetMock = vi.fn();

vi.mock('next/headers', () => ({
  cookies: () => ({
    getAll: () => [],
    get: vi.fn().mockReturnValue(undefined),
    set: cookieSetMock,
  }),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: () => ({
    auth: { signInWithPassword: signInMock },
  }),
  createServiceClient: () => ({
    from: (t: string) => {
      if (t === 'audit_log') return { insert: auditInsertMock };
      return {};
    },
  }),
}));

// Import after mocks are set up
const { POST } = await import('@/app/api/auth/login/route');

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeRequest(
  body: unknown,
  headers: Record<string, string> = {},
  options: { rawBody?: string } = {},
) {
  return new Request('http://localhost:3002/api/auth/login', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3002',
      host: 'localhost:3002',
      ...headers,
    },
    body: options.rawBody ?? JSON.stringify(body),
  });
}

const validBody = {
  email: 'admin@example.com',
  password: 'securepassword12',
};

// ─── Tests ───────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/auth/login', () => {
  it('1. 403 for cross-origin', async () => {
    const res = await POST(
      makeRequest(validBody, { origin: 'http://evil.example.com' }),
    );
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error?.code).toBe('forbidden');
    expect(signInMock).not.toHaveBeenCalled();
    expect(auditInsertMock).not.toHaveBeenCalled();
    expect(cookieSetMock).not.toHaveBeenCalled();
  });

  it('2. 400 for malformed JSON body', async () => {
    const res = await POST(makeRequest(undefined, {}, { rawBody: '{not json' }));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error?.code).toBe('bad_request');
    expect(signInMock).not.toHaveBeenCalled();
  });

  it('3. 400 for bad email format', async () => {
    const res = await POST(
      makeRequest({ email: 'not-an-email', password: 'securepassword12' }),
    );
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error?.code).toBe('bad_request');
    expect(signInMock).not.toHaveBeenCalled();
  });

  it('4. 401 on auth error + audits login.failure with reason=bad_password', async () => {
    signInMock.mockResolvedValue({
      data: { user: null },
      error: { message: 'Invalid login credentials' },
    });
    auditInsertMock.mockResolvedValue({ error: null });

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error?.code).toBe('invalid_credentials');
    expect(auditInsertMock).toHaveBeenCalled();
    const auditArg = auditInsertMock.mock.calls[0]?.[0];
    expect(auditArg?.action).toBe('login.failure');
    expect(auditArg?.metadata?.reason).toBe('bad_password');
    expect(auditArg?.metadata?.email).toBe(validBody.email);
    // Failed login must NOT set the pending_totp cookie.
    expect(cookieSetMock).not.toHaveBeenCalled();
  });

  it('5. 401 when data.user is null (no error but no user)', async () => {
    signInMock.mockResolvedValue({ data: { user: null }, error: null });
    auditInsertMock.mockResolvedValue({ error: null });

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error?.code).toBe('invalid_credentials');
    expect(auditInsertMock).toHaveBeenCalled();
    const auditArg = auditInsertMock.mock.calls[0]?.[0];
    expect(auditArg?.action).toBe('login.failure');
    expect(auditArg?.metadata?.reason).toBe('bad_password');
    expect(cookieSetMock).not.toHaveBeenCalled();
  });

  it('6. 200 on happy path + no audit yet', async () => {
    signInMock.mockResolvedValue({
      data: { user: { id: 'u1' } },
      error: null,
    });

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({ ok: true });
    // Audit fires on 2FA success in verify-2fa, not here.
    expect(auditInsertMock).not.toHaveBeenCalled();
    // Server sets the pending_totp gate cookie.
    expect(cookieSetMock).toHaveBeenCalledWith(
      'pending_totp',
      '1',
      expect.objectContaining({ path: '/', sameSite: 'lax' }),
    );
  });

  it('7. audit email is lowercased/trimmed per zod parse', async () => {
    signInMock.mockResolvedValue({
      data: { user: null },
      error: { message: 'Invalid login credentials' },
    });
    auditInsertMock.mockResolvedValue({ error: null });

    const res = await POST(
      makeRequest({ email: '  FOO@EXAMPLE.COM  ', password: 'securepassword12' }),
    );

    expect(res.status).toBe(401);
    expect(auditInsertMock).toHaveBeenCalled();
    const auditArg = auditInsertMock.mock.calls[0]?.[0];
    expect(auditArg?.metadata?.email).toBe('foo@example.com');
    // signInWithPassword also receives the normalized email.
    expect(signInMock).toHaveBeenCalledWith({
      email: 'foo@example.com',
      password: 'securepassword12',
    });
  });
});
