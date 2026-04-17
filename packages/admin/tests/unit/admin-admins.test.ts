import { describe, it, expect, vi, beforeEach } from 'vitest';

const getUserMock = vi.fn();
const adminSelectMock = vi.fn();
const adminsListMock = vi.fn();
const adminsDeleteMock = vi.fn();
const adminsDeleteAuthMock = vi.fn();
const auditInsertMock = vi.fn();

vi.mock('next/headers', () => ({
  cookies: () => ({ getAll: () => [], get: vi.fn().mockReturnValue(undefined), set: vi.fn() }),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: () => ({ auth: { getUser: getUserMock } }),
  createServiceClient: () => ({
    auth: { admin: { deleteUser: adminsDeleteAuthMock } },
    from: (t: string) => {
      if (t === 'admins') {
        return {
          select: (_cols?: string) => ({
            eq: () => ({ single: adminSelectMock }),
            order: () => adminsListMock(),
          }),
          delete: () => ({ eq: adminsDeleteMock }),
        };
      }
      if (t === 'audit_log') return { insert: auditInsertMock };
      return {};
    },
  }),
}));

const { GET, DELETE } = await import('@/app/api/admin/admins/route');

function makeRequest(
  method: 'GET' | 'DELETE',
  url = 'http://localhost:3002/api/admin/admins',
  headers: Record<string, string> = {},
) {
  return new Request(url, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3002',
      host: 'localhost:3002',
      ...headers,
    },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
});

describe('DELETE /api/admin/admins', () => {
  it('returns 401 for unauthenticated caller', async () => {
    getUserMock.mockResolvedValue({ data: { user: null }, error: null });
    const res = await DELETE(
      makeRequest('DELETE', 'http://localhost:3002/api/admin/admins?id=u2'),
    );
    expect(res.status).toBe(401);
    expect(adminsDeleteAuthMock).not.toHaveBeenCalled();
    expect(auditInsertMock).not.toHaveBeenCalled();
  });

  it('returns 401 when admin has not completed 2FA', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: null },
      error: null,
    });
    const res = await DELETE(
      makeRequest('DELETE', 'http://localhost:3002/api/admin/admins?id=u2'),
    );
    const body = await res.json();
    expect(res.status).toBe(401);
    expect(body.error?.code).toBe('unauthorized');
    expect(adminsDeleteAuthMock).not.toHaveBeenCalled();
  });

  it('returns 403 for non-super-admin', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'admin', totp_verified_at: '2026-01-01' },
      error: null,
    });
    const res = await DELETE(
      makeRequest('DELETE', 'http://localhost:3002/api/admin/admins?id=u2'),
    );
    expect(res.status).toBe(403);
    expect(adminsDeleteAuthMock).not.toHaveBeenCalled();
  });

  it('returns 403 for cross-origin DELETE', async () => {
    const res = await DELETE(
      makeRequest('DELETE', 'http://localhost:3002/api/admin/admins?id=u2', {
        origin: 'http://evil.example.com',
      }),
    );
    expect(res.status).toBe(403);
    // CSRF guard fires BEFORE session check — no getUser call.
    expect(getUserMock).not.toHaveBeenCalled();
  });

  it('returns 400 when id missing', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' },
      error: null,
    });
    const res = await DELETE(makeRequest('DELETE'));
    expect(res.status).toBe(400);
    expect(adminsDeleteAuthMock).not.toHaveBeenCalled();
    expect(auditInsertMock).not.toHaveBeenCalled();
  });

  it('returns 400 for self-delete attempt', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' },
      error: null,
    });
    const res = await DELETE(
      makeRequest('DELETE', 'http://localhost:3002/api/admin/admins?id=u1'),
    );
    expect(res.status).toBe(400);
    expect(adminsDeleteAuthMock).not.toHaveBeenCalled();
    expect(auditInsertMock).not.toHaveBeenCalled();
  });

  it('deletes user for super_admin + audits with target_id', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' },
      error: null,
    });
    adminsDeleteAuthMock.mockResolvedValue({ data: { user: null }, error: null });
    adminsDeleteMock.mockResolvedValue({ error: null });
    auditInsertMock.mockResolvedValue({ error: null });

    const res = await DELETE(
      makeRequest('DELETE', 'http://localhost:3002/api/admin/admins?id=u2'),
    );

    expect(res.status).toBe(200);
    expect(adminsDeleteAuthMock).toHaveBeenCalledWith('u2');
    // Defensive cleanup — admins.delete().eq('id', 'u2')
    expect(adminsDeleteMock).toHaveBeenCalledWith('id', 'u2');
    // Audit with target_id (no metadata — email isn't needed)
    expect(auditInsertMock).toHaveBeenCalled();
    const auditArg = auditInsertMock.mock.calls[0]?.[0];
    expect(auditArg?.action).toBe('admin.removed');
    expect(auditArg?.actor_id).toBe('u1');
    expect(auditArg?.target_id).toBe('u2');
  });

  it('returns 500 when auth deleteUser fails', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' },
      error: null,
    });
    adminsDeleteAuthMock.mockResolvedValue({
      data: null,
      error: { message: 'auth service unavailable' },
    });

    const res = await DELETE(
      makeRequest('DELETE', 'http://localhost:3002/api/admin/admins?id=u2'),
    );
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body.error?.code).toBe('db_error');
    // Neither defensive row delete nor audit should fire when auth delete fails.
    expect(adminsDeleteMock).not.toHaveBeenCalled();
    expect(auditInsertMock).not.toHaveBeenCalled();
  });
});

describe('GET /api/admin/admins', () => {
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

  it('returns 200 + rows for super_admin', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' },
      error: null,
    });
    adminsListMock.mockResolvedValue({
      data: [
        { id: 'u1', email: 'a@b.co', role: 'super_admin', created_at: '2026-01-01' },
        { id: 'u2', email: 'c@d.co', role: 'admin', created_at: '2026-01-02' },
      ],
      error: null,
    });
    const res = await GET();
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.rows).toHaveLength(2);
    expect(body.rows[0].email).toBe('a@b.co');
  });

  it('returns 500 when list query errors', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'a@b.co', role: 'super_admin', totp_verified_at: '2026-01-01' },
      error: null,
    });
    adminsListMock.mockResolvedValue({ data: null, error: { message: 'db down' } });
    const res = await GET();
    expect(res.status).toBe(500);
  });
});
