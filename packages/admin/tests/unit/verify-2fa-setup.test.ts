import { describe, it, expect, vi, beforeEach } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const getUserMock = vi.fn();
const adminsSelectMock = vi.fn();
const adminsUpdateMock = vi.fn();
const backupInsertMock = vi.fn();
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

// ─── Tests ───────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  // Provide a valid encryption key for crypto module
  process.env.TOTP_ENCRYPTION_KEY = 'a'.repeat(64);
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
});

describe('GET /api/auth/verify-2fa-setup', () => {
  it('4. GET: no existing secret → 200, otpauthUri matches /^otpauth:\\/\\/totp\\//, secret is a string', async () => {
    getUserMock.mockResolvedValue({
      data: { user: { id: 'u1' } },
      error: null,
    });
    // Admin has no totp_secret yet
    adminsSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'admin@example.com', totp_secret: null },
      error: null,
    });
    // The update to store the new encrypted secret
    adminsUpdateMock.mockResolvedValue({ error: null });

    const res = await GET(makeRequest('GET'));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(typeof json.secret).toBe('string');
    expect(json.secret.length).toBeGreaterThan(0);
    expect(json.otpauthUri).toMatch(/^otpauth:\/\/totp\//);
    // Update should have been called to persist the new secret
    expect(adminsUpdateMock).toHaveBeenCalled();
  });
});

describe('POST /api/auth/verify-2fa-setup', () => {
  it('1. valid TOTP → 200, backupCodes array length 8, adminUpdate called, backupInsert called', async () => {
    // Import the actual TOTP lib to generate a valid token for the test secret
    const { generateTotpSecret, totpUri: _totpUri, verifyTotp: _v } = await import(
      '@/lib/auth/totp'
    );
    const { encryptSecret } = await import('@/lib/auth/crypto');
    const { TOTP, Secret } = await import('otpauth');

    const secret = generateTotpSecret();
    const encryptedSecret = encryptSecret(secret);

    // Generate the current valid TOTP token
    const totp = new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30 });
    const token = totp.generate();

    getUserMock.mockResolvedValue({
      data: { user: { id: 'u1' } },
      error: null,
    });
    adminsSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'admin@example.com', totp_secret: encryptedSecret },
      error: null,
    });
    backupInsertMock.mockResolvedValue({ error: null });
    adminsUpdateMock.mockResolvedValue({ error: null });
    auditInsertMock.mockResolvedValue({ error: null });

    const res = await POST(makeRequest('POST', { token }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(Array.isArray(json.backupCodes)).toBe(true);
    expect(json.backupCodes).toHaveLength(8);
    expect(adminsUpdateMock).toHaveBeenCalled();
    expect(backupInsertMock).toHaveBeenCalled();
  });

  it('2. wrong TOTP → 400', async () => {
    const { generateTotpSecret } = await import('@/lib/auth/totp');
    const { encryptSecret } = await import('@/lib/auth/crypto');

    const secret = generateTotpSecret();
    const encryptedSecret = encryptSecret(secret);

    getUserMock.mockResolvedValue({
      data: { user: { id: 'u1' } },
      error: null,
    });
    adminsSelectMock.mockResolvedValue({
      data: { id: 'u1', email: 'admin@example.com', totp_secret: encryptedSecret },
      error: null,
    });

    const res = await POST(makeRequest('POST', { token: '000000' }));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error?.code).toBe('invalid_token');
  });

  it('3. no session → 401', async () => {
    getUserMock.mockResolvedValue({
      data: { user: null },
      error: null,
    });

    const res = await POST(makeRequest('POST', { token: '123456' }));
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error?.code).toBe('unauthenticated');
  });
});
