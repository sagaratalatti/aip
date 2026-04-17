import { describe, it, expect, vi, beforeEach } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const createUserMock = vi.fn();
const deleteUserMock = vi.fn();
const adminsInsertMock = vi.fn();
const adminsCountMock = vi.fn();
const inviteSelectMock = vi.fn();
const inviteInsertMock = vi.fn();
const inviteUpdateMock = vi.fn();
const auditInsertMock = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({
    auth: {
      admin: {
        createUser: createUserMock,
        deleteUser: deleteUserMock,
      },
    },
    from: (table: string) => {
      if (table === 'invite_codes') {
        return {
          select: () => ({
            eq: () => ({
              single: inviteSelectMock,
            }),
          }),
          insert: inviteInsertMock,
          // CAS redemption chain: .update().eq().is().select()
          update: () => ({
            eq: () => ({
              is: () => ({
                select: inviteUpdateMock,
              }),
            }),
          }),
        };
      }
      if (table === 'admins') {
        return {
          insert: adminsInsertMock,
          // .select('*', { head: true, count: 'exact' }) returns PromiseLike<{count}>
          select: (_col: string, opts?: { head?: boolean }) =>
            opts?.head ? adminsCountMock() : { eq: () => ({ single: vi.fn() }) },
        };
      }
      if (table === 'audit_log') {
        return {
          insert: auditInsertMock,
        };
      }
      return {};
    },
  }),
}));

// Import after mocks are set up
const { POST } = await import('@/app/api/auth/accept-invite/route');

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeRequest(body: Record<string, unknown>, headers: Record<string, string> = {}) {
  return new Request('http://localhost:3002/api/auth/accept-invite', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      // Provide matching Origin/Host by default so the same-origin check passes.
      origin: 'http://localhost:3002',
      host: 'localhost:3002',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

const validBody = {
  code: 'INVITE-CODE-123',
  email: 'newadmin@example.com',
  password: 'securepassword12',
};

// ─── Tests ───────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  process.env.BOOTSTRAP_INVITE_CODE = 'BOOTSTRAP-CODE-XYZ';
});

describe('POST /api/auth/accept-invite', () => {
  it('1. valid invite + valid signup → 200, createUser called, admins insert called, audit insert called', async () => {
    inviteSelectMock.mockResolvedValue({
      data: {
        code: validBody.code,
        role: 'admin',
        redeemed_at: null,
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      },
      error: null,
    });
    createUserMock.mockResolvedValue({
      data: { user: { id: 'u1' } },
      error: null,
    });
    adminsInsertMock.mockResolvedValue({ error: null });
    inviteUpdateMock.mockResolvedValue({ data: [{ code: validBody.code }], error: null });
    auditInsertMock.mockResolvedValue({ error: null });

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({ ok: true, next: '/setup-2fa' });
    expect(createUserMock).toHaveBeenCalledWith({
      email: validBody.email,
      password: validBody.password,
      email_confirm: true,
    });
    expect(adminsInsertMock).toHaveBeenCalledWith({ id: 'u1', email: validBody.email, role: 'admin' });
    expect(auditInsertMock).toHaveBeenCalled();
  });

  it('2. expired invite → 400 invalid_invite', async () => {
    inviteSelectMock.mockResolvedValue({
      data: {
        code: validBody.code,
        role: 'admin',
        redeemed_at: null,
        expires_at: new Date(Date.now() - 1000).toISOString(),
      },
      error: null,
    });

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error?.code).toBe('invalid_invite');
  });

  it('3. redeemed invite → 400 invalid_invite', async () => {
    inviteSelectMock.mockResolvedValue({
      data: {
        code: validBody.code,
        role: 'admin',
        redeemed_at: '2026-01-01T00:00:00Z',
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      },
      error: null,
    });

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error?.code).toBe('invalid_invite');
  });

  it('4. bootstrap code when admins.count=0 → 200, admins insert with role=super_admin', async () => {
    const bootstrapBody = {
      code: 'BOOTSTRAP-CODE-XYZ',
      email: 'superadmin@example.com',
      password: 'securepassword12',
    };

    // invite_codes lookup returns not found
    inviteSelectMock.mockResolvedValue({ data: null, error: { code: 'PGRST116' } });
    // admins count returns 0
    adminsCountMock.mockResolvedValue({ count: 0, error: null });
    // insert synthesized invite_codes row succeeds
    inviteInsertMock.mockResolvedValue({ error: null });
    createUserMock.mockResolvedValue({
      data: { user: { id: 'u2' } },
      error: null,
    });
    adminsInsertMock.mockResolvedValue({ error: null });
    inviteUpdateMock.mockResolvedValue({ data: [{ code: bootstrapBody.code }], error: null });
    auditInsertMock.mockResolvedValue({ error: null });

    const res = await POST(makeRequest(bootstrapBody));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({ ok: true, next: '/setup-2fa' });
    expect(adminsCountMock).toHaveBeenCalled();
    expect(adminsInsertMock).toHaveBeenCalledWith({
      id: 'u2',
      email: bootstrapBody.email,
      role: 'super_admin',
    });
  });

  it('5. bootstrap code when admins.count=3 → 400 invalid_invite', async () => {
    const bootstrapBody = {
      code: 'BOOTSTRAP-CODE-XYZ',
      email: 'superadmin@example.com',
      password: 'securepassword12',
    };

    // invite_codes lookup returns not found
    inviteSelectMock.mockResolvedValue({ data: null, error: { code: 'PGRST116' } });
    // admins count returns 3
    adminsCountMock.mockResolvedValue({ count: 3, error: null });

    const res = await POST(makeRequest(bootstrapBody));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error?.code).toBe('invalid_invite');
    expect(adminsCountMock).toHaveBeenCalled();
  });

  it('6. zod rejects short password → 400 bad_request (no createUser)', async () => {
    const res = await POST(
      makeRequest({ ...validBody, password: 'short' }),
    );
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error?.code).toBe('bad_request');
    expect(createUserMock).not.toHaveBeenCalled();
  });

  it('7. createUser failure → 400, admins never inserted, user never deleted', async () => {
    inviteSelectMock.mockResolvedValue({
      data: {
        code: validBody.code,
        role: 'admin',
        redeemed_at: null,
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      },
      error: null,
    });
    createUserMock.mockResolvedValue({
      data: null,
      error: { message: 'email already registered' },
    });

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error?.code).toBe('signup_failed');
    expect(adminsInsertMock).not.toHaveBeenCalled();
    expect(deleteUserMock).not.toHaveBeenCalled();
  });

  it('8. admins.insert failure → 500 + auth user rolled back (B1)', async () => {
    inviteSelectMock.mockResolvedValue({
      data: {
        code: validBody.code,
        role: 'admin',
        redeemed_at: null,
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      },
      error: null,
    });
    createUserMock.mockResolvedValue({
      data: { user: { id: 'u-orphan' } },
      error: null,
    });
    adminsInsertMock.mockResolvedValue({
      error: { message: 'constraint violation' },
    });
    deleteUserMock.mockResolvedValue({ error: null });

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.error?.code).toBe('signup_failed');
    expect(deleteUserMock).toHaveBeenCalledWith('u-orphan');
  });

  it('9. invite redeem update failure → 500 + admin rolled back (B3 replay guard)', async () => {
    inviteSelectMock.mockResolvedValue({
      data: {
        code: validBody.code,
        role: 'admin',
        redeemed_at: null,
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      },
      error: null,
    });
    createUserMock.mockResolvedValue({
      data: { user: { id: 'u-replay' } },
      error: null,
    });
    adminsInsertMock.mockResolvedValue({ error: null });
    inviteUpdateMock.mockResolvedValue({
      data: null,
      error: { message: 'network error' },
    });
    deleteUserMock.mockResolvedValue({ error: null });

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.error?.code).toBe('signup_failed');
    expect(deleteUserMock).toHaveBeenCalledWith('u-replay');
    expect(auditInsertMock).not.toHaveBeenCalled();
  });

  it('10. cross-origin POST → 403 forbidden', async () => {
    const res = await POST(
      makeRequest(validBody, { origin: 'http://evil.example.com' }),
    );
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error?.code).toBe('forbidden');
    expect(createUserMock).not.toHaveBeenCalled();
  });

  it('11. email normalized to lowercase and trimmed', async () => {
    inviteSelectMock.mockResolvedValue({
      data: {
        code: validBody.code,
        role: 'admin',
        redeemed_at: null,
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      },
      error: null,
    });
    createUserMock.mockResolvedValue({
      data: { user: { id: 'u-norm' } },
      error: null,
    });
    adminsInsertMock.mockResolvedValue({ error: null });
    inviteUpdateMock.mockResolvedValue({ data: [{ code: validBody.code }], error: null });
    auditInsertMock.mockResolvedValue({ error: null });

    const res = await POST(
      makeRequest({ ...validBody, email: '  Admin@Example.COM  ' }),
    );

    expect(res.status).toBe(200);
    expect(createUserMock).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'admin@example.com' }),
    );
    expect(adminsInsertMock).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'admin@example.com' }),
    );
  });

  it('12. race loser gets 409 and auth user is rolled back', async () => {
    // Simulates a concurrent redeem: the earlier read-check passed (redeemed_at
    // was still null at step 2), but by the time we CAS, another request has
    // already stamped redeemed_at → the CAS `.is('redeemed_at', null)` matches
    // zero rows and Supabase returns `{ data: [], error: null }`.
    inviteSelectMock.mockResolvedValue({
      data: {
        code: validBody.code,
        role: 'admin',
        redeemed_at: null,
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      },
      error: null,
    });
    createUserMock.mockResolvedValue({
      data: { user: { id: 'u-race' } },
      error: null,
    });
    adminsInsertMock.mockResolvedValue({ error: null });
    // CAS returns zero affected rows — race lost
    inviteUpdateMock.mockResolvedValue({ data: [], error: null });
    deleteUserMock.mockResolvedValue({ error: null });

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(409);
    expect(json.error?.code).toBe('race_lost');
    expect(deleteUserMock).toHaveBeenCalledWith('u-race');
    // Audit should not fire on race loss — the user was never actually provisioned.
    expect(auditInsertMock).not.toHaveBeenCalled();
  });
});
