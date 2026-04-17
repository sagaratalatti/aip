import { describe, it, expect, vi, beforeEach } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const getUserMock = vi.fn();
const adminsSelectMock = vi.fn();
const adminsUpdateMock = vi.fn();
const backupInsertMock = vi.fn();
const backupDeleteMock = vi.fn();
const auditInsertMock = vi.fn();

vi.mock('next/headers', () => ({
  cookies: () => ({
    getAll: () => [],
    set: vi.fn(),
  }),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: () => ({
    auth: {
      getUser: getUserMock,
    },
  }),
  createServiceClient: () => ({
    from: (table: string) => {
      if (table === 'admins') {
        return {
          select: () => ({
            eq: () => ({
              single: adminsSelectMock,
            }),
          }),
          update: () => ({
            eq: adminsUpdateMock,
          }),
        };
      }
      if (table === 'backup_codes') {
        return {
          insert: backupInsertMock,
          delete: () => ({
            eq: backupDeleteMock,
          }),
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
const { GET, POST } = await import('@/app/api/auth/verify-2fa-setup/route');

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeRequest(
  method: 'GET' | 'POST',
  body?: Record<string, unknown>,
  headers: Record<string, string> = {},
) {
  return new Request('http://localhost:3002/api/auth/verify-2fa-setup', {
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

async function validTokenFor(encryptedSecret: string) {
  const { decryptSecret } = await import('@/lib/auth/crypto');
  const { TOTP, Secret } = await import('otpauth');
  const secret = decryptSecret(encryptedSecret);
  const totp = new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30 });
  return totp.generate();
}

async function freshEncryptedSecret() {
  const { generateTotpSecret } = await import('@/lib/auth/totp');
  const { encryptSecret } = await import('@/lib/auth/crypto');
  return encryptSecret(generateTotpSecret());
}

// ─── Tests ───────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  process.env.TOTP_ENCRYPTION_KEY = 'a'.repeat(64);
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
  // Defaults that let the happy path proceed; tests override as needed.
  backupDeleteMock.mockResolvedValue({ error: null });
  backupInsertMock.mockResolvedValue({ error: null });
  adminsUpdateMock.mockResolvedValue({ error: null });
  auditInsertMock.mockResolvedValue({ error: null });
});

describe('GET /api/auth/verify-2fa-setup', () => {
  it('no existing secret → 200, otpauthUri + secret returned, admins update called', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminsSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'admin@example.com', totp_secret: null },
      error: null,
    });

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(typeof json.secret).toBe('string');
    expect(json.secret.length).toBeGreaterThan(0);
    expect(json.otpauthUri).toMatch(/^otpauth:\/\/totp\//);
    expect(adminsUpdateMock).toHaveBeenCalled();
  });

  it('existing secret → 200, SAME secret decrypted, update NOT called (no rotation)', async () => {
    const encryptedSecret = await freshEncryptedSecret();
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminsSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'admin@example.com', totp_secret: encryptedSecret },
      error: null,
    });

    const res = await GET();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(typeof json.secret).toBe('string');
    expect(json.otpauthUri).toMatch(/^otpauth:\/\/totp\//);
    // The admins.update call path should not run when secret already exists.
    expect(adminsUpdateMock).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/verify-2fa-setup', () => {
  it('1. valid TOTP → 200, 8 backupCodes, wipe+insert+update called, audit with EMPTY metadata', async () => {
    const encryptedSecret = await freshEncryptedSecret();
    const token = await validTokenFor(encryptedSecret);

    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminsSelectMock.mockResolvedValue({
      data: {
        id: 'u1',
        email: 'admin@example.com',
        totp_secret: encryptedSecret,
        totp_verified_at: null,
      },
      error: null,
    });

    const res = await POST(makeRequest('POST', { token }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(Array.isArray(json.backupCodes)).toBe(true);
    expect(json.backupCodes).toHaveLength(8);
    expect(backupDeleteMock).toHaveBeenCalled();
    expect(backupInsertMock).toHaveBeenCalled();
    expect(adminsUpdateMock).toHaveBeenCalled();
    // Audit metadata must be empty — no token, no backup codes, no secret.
    expect(auditInsertMock).toHaveBeenCalled();
    const auditCall = auditInsertMock.mock.calls[0]?.[0];
    expect(auditCall?.action).toBe('2fa.setup');
    expect(auditCall?.metadata).toEqual({});
  });

  it('2. wrong TOTP → 400 invalid_token', async () => {
    const encryptedSecret = await freshEncryptedSecret();

    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminsSelectMock.mockResolvedValue({
      data: {
        id: 'u1',
        email: 'admin@example.com',
        totp_secret: encryptedSecret,
        totp_verified_at: null,
      },
      error: null,
    });

    const res = await POST(makeRequest('POST', { token: '000000' }));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error?.code).toBe('invalid_token');
  });

  it('3. no session → 401 unauthenticated', async () => {
    getUserMock.mockResolvedValue({ data: { user: null }, error: null });

    const res = await POST(makeRequest('POST', { token: '123456' }));
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error?.code).toBe('unauthenticated');
  });

  it('4. bad token format (non-digits) → 400 bad_request (no DB touched)', async () => {
    const res = await POST(makeRequest('POST', { token: 'abc12' }));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error?.code).toBe('bad_request');
    expect(getUserMock).not.toHaveBeenCalled();
    expect(backupInsertMock).not.toHaveBeenCalled();
  });

  it('5. totp_secret null (GET never called) → 400 bad_state', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminsSelectMock.mockResolvedValue({
      data: {
        id: 'u1',
        email: 'admin@example.com',
        totp_secret: null,
        totp_verified_at: null,
      },
      error: null,
    });

    const res = await POST(makeRequest('POST', { token: '123456' }));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error?.code).toBe('bad_state');
    expect(backupInsertMock).not.toHaveBeenCalled();
  });

  it('6. already-verified admin → 409 already_verified (no code rotation)', async () => {
    const encryptedSecret = await freshEncryptedSecret();
    const token = await validTokenFor(encryptedSecret);

    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    adminsSelectMock.mockResolvedValue({
      data: {
        id: 'u1',
        email: 'admin@example.com',
        totp_secret: encryptedSecret,
        totp_verified_at: '2026-04-17T12:00:00Z',
      },
      error: null,
    });

    const res = await POST(makeRequest('POST', { token }));
    const json = await res.json();

    expect(res.status).toBe(409);
    expect(json.error?.code).toBe('already_verified');
    // Critical: must not rotate backup codes for an already-verified admin.
    expect(backupDeleteMock).not.toHaveBeenCalled();
    expect(backupInsertMock).not.toHaveBeenCalled();
    expect(adminsUpdateMock).not.toHaveBeenCalled();
  });

  it('7. cross-origin POST → 403 forbidden (checked before body parse)', async () => {
    const res = await POST(
      makeRequest('POST', { token: '123456' }, { origin: 'http://evil.example.com' }),
    );
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error?.code).toBe('forbidden');
    expect(getUserMock).not.toHaveBeenCalled();
  });
});
