import { describe, it, expect, vi, beforeEach } from 'vitest';

const getUserMock = vi.fn();
const adminSelectMock = vi.fn();
const invitesInsertMock = vi.fn();
const invitesSelectMock = vi.fn();
const auditInsertMock = vi.fn();

vi.mock('next/headers', () => ({
  cookies: () => ({ getAll: () => [], get: vi.fn().mockReturnValue(undefined), set: vi.fn() }),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: () => ({ auth: { getUser: getUserMock } }),
  createServiceClient: () => ({
    from: (t: string) => {
      if (t === 'admins') {
        return {
          select: () => ({ eq: () => ({ single: adminSelectMock }) }),
        };
      }
      if (t === 'invite_codes') {
        return {
          insert: invitesInsertMock,
          select: () => ({
            order: () => invitesSelectMock(),
          }),
        };
      }
      if (t === 'audit_log') return { insert: auditInsertMock };
      return {};
    },
  }),
}));

const { POST, GET } = await import('@/app/api/admin/invites/route');

function makeRequest(
  method: 'GET' | 'POST',
  body?: Record<string, unknown>,
  headers: Record<string, string> = {},
) {
  return new Request('http://localhost:3002/api/admin/invites', {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3002',
      host: 'localhost:3002',
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
});

describe('POST /api/admin/invites', () => {
  it('returns 403 for non-super-admin', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'admin', totp_verified_at: '2026-01-01' },
      error: null,
    });
    const res = await POST(makeRequest('POST', { role: 'admin' }));
    expect(res.status).toBe(403);
  });

  it('returns 401 for unauthenticated caller', async () => {
    getUserMock.mockResolvedValue({ data: { user: null }, error: null });
    const res = await POST(makeRequest('POST', { role: 'admin' }));
    expect(res.status).toBe(401);
  });

  it('returns 401 when admin has not completed 2FA', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: null },
      error: null,
    });
    const res = await POST(makeRequest('POST', { role: 'admin' }));
    const body = await res.json();
    expect(res.status).toBe(401);
    expect(body.error?.code).toBe('unauthorized');
    expect(invitesInsertMock).not.toHaveBeenCalled();
  });

  it('returns 403 for cross-origin POST', async () => {
    const res = await POST(makeRequest('POST', { role: 'admin' }, { origin: 'http://evil.example.com' }));
    expect(res.status).toBe(403);
    // CSRF guard fires BEFORE session check — no getUser call.
    expect(getUserMock).not.toHaveBeenCalled();
  });

  it('returns 400 for bad body', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' },
      error: null,
    });
    const res = await POST(makeRequest('POST', { role: 'not_a_role' }));
    expect(res.status).toBe(400);
    expect(invitesInsertMock).not.toHaveBeenCalled();
  });

  it('creates invite for super_admin with 16-char base32 code', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' },
      error: null,
    });
    invitesInsertMock.mockResolvedValue({ error: null });
    auditInsertMock.mockResolvedValue({ error: null });

    const res = await POST(makeRequest('POST', { role: 'admin' }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.code).toMatch(/^[A-Z2-7]{16}$/);
    expect(body.role).toBe('admin');
    expect(typeof body.expiresAt).toBe('string');
    // Actor binding: invite row carries created_by and the returned code/role
    expect(invitesInsertMock).toHaveBeenCalledWith(
      expect.objectContaining({ created_by: 'u1', role: 'admin', code: body.code }),
    );
    // Audit log metadata logs only the last 4 chars of the code — never the
    // full redemption token (see audit.ts metadata contract).
    expect(auditInsertMock).toHaveBeenCalled();
    const auditArg = auditInsertMock.mock.calls[0]?.[0];
    expect(auditArg?.action).toBe('invite.created');
    expect(auditArg?.actor_id).toBe('u1');
    expect(auditArg?.metadata).toEqual({ codeSuffix: body.code.slice(-4), role: 'admin' });
  });

  it('returns 500 when insert fails', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' },
      error: null,
    });
    invitesInsertMock.mockResolvedValue({ error: { message: 'PK violation' } });

    const res = await POST(makeRequest('POST', { role: 'admin' }));
    expect(res.status).toBe(500);
    // Audit should not fire on insert failure
    expect(auditInsertMock).not.toHaveBeenCalled();
  });
});

describe('GET /api/admin/invites', () => {
  it('returns 401 for unauthenticated caller', async () => {
    getUserMock.mockResolvedValue({ data: { user: null }, error: null });
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('returns 403 for non-super-admin', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'admin', totp_verified_at: '2026-01-01' },
      error: null,
    });
    const res = await GET();
    expect(res.status).toBe(403);
  });

  it('returns rows for super_admin', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' },
      error: null,
    });
    invitesSelectMock.mockResolvedValue({
      data: [
        { code: 'X', role: 'admin', created_at: '2026-01-01', expires_at: '2026-01-08', redeemed_at: null, redeemed_by: null },
      ],
      error: null,
    });
    const res = await GET();
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0].code).toBe('X');
  });

  it('returns 500 when list query errors', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' },
      error: null,
    });
    invitesSelectMock.mockResolvedValue({ data: null, error: { message: 'db down' } });
    const res = await GET();
    expect(res.status).toBe(500);
  });
});
