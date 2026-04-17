import { describe, it, expect, vi, beforeEach } from 'vitest';
import { generateTotpSecret } from '@/lib/auth/totp';
import { encryptSecret } from '@/lib/auth/crypto';
import { hashBackupCode } from '@/lib/auth/backup-codes';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const getUserMock = vi.fn();
const adminSelectMock = vi.fn();

/**
 * Captures the object passed to admins.update(). Inspected in replay test.
 * Shape: called as update(obj) → chainable result.
 */
const adminUpdateCapture = vi.fn();

/**
 * Terminal mock for the TOTP step CAS path:
 *   .update(obj).eq().or().select('id')
 * Returns { data, error }.
 */
const adminStepSelectMock = vi.fn();

/**
 * Terminal mock for the last_login_at path:
 *   await .update(obj).eq()   (awaited directly as thenable)
 * Returns { error }.
 */
const adminLoginEqMock = vi.fn();

const backupListMock = vi.fn();
/**
 * Terminal mock for the backup code CAS path:
 *   .update(obj).eq().is().select('id')
 * Returns { data, error }.
 */
const backupUpdateMock = vi.fn();

const auditInsertMock = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: () => ({ auth: { getUser: getUserMock } }),
  createServiceClient: () => ({
    from: (t: string) => {
      if (t === 'admins') {
        return {
          select: () => ({ eq: () => ({ single: adminSelectMock }) }),
          update: (obj: unknown) => {
            adminUpdateCapture(obj);
            return {
              eq: () => ({
                // TOTP step CAS path: .or().select()
                or: () => ({
                  select: adminStepSelectMock,
                }),
                // last_login_at path: awaited directly as a thenable
                then: (
                  onFulfilled: (v: unknown) => unknown,
                  onRejected?: (e: unknown) => unknown,
                ) => adminLoginEqMock().then(onFulfilled, onRejected),
              }),
            };
          },
        };
      }
      if (t === 'backup_codes') {
        return {
          select: () => ({ eq: () => ({ is: () => backupListMock() }) }),
          // Backup CAS path: .update().eq().is().select()
          update: () => ({
            eq: () => ({
              is: () => ({
                select: backupUpdateMock,
              }),
            }),
          }),
        };
      }
      if (t === 'audit_log') {
        return { insert: auditInsertMock };
      }
      return {};
    },
  }),
}));

// D7: getAll-based cookie mock so createServerClient duck-types SupabaseCookieStore
vi.mock('next/headers', () => ({
  cookies: () => ({ getAll: () => [], set: vi.fn() }),
}));

// Import after mocks are set up
const { POST } = await import('@/app/api/auth/verify-2fa/route');

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * D8: makeRequest helper with same-origin headers by default.
 * Matches pattern from tests/unit/accept-invite.test.ts.
 */
function makeRequest(body: Record<string, unknown>, headers: Record<string, string> = {}) {
  return new Request('http://localhost:3002/api/auth/verify-2fa', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      // Provide matching Origin/Host by default so same-origin check passes.
      origin: 'http://localhost:3002',
      host: 'localhost:3002',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

// ─── Setup ───────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  process.env.TOTP_ENCRYPTION_KEY = 'a'.repeat(64);
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
  // Default: audit always succeeds unless test overrides
  auditInsertMock.mockResolvedValue({ error: null });
  // Default: TOTP step CAS wins — returns one affected row
  adminStepSelectMock.mockResolvedValue({ data: [{ id: 'u1' }], error: null });
  // Default: last_login_at update succeeds
  adminLoginEqMock.mockResolvedValue({ error: null });
  // Default: backup code CAS succeeds — returns one affected row
  backupUpdateMock.mockResolvedValue({ data: [{ id: 'bc1' }], error: null });
});

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('POST /api/auth/verify-2fa', () => {
  // ── Happy path: valid TOTP ──────────────────────────────────────────────────

  it('accepts a valid TOTP and returns 200 with next redirect', async () => {
    const secret = generateTotpSecret();
    const { TOTP, Secret } = await import('otpauth');
    const token = new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30 }).generate();

    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValue({
      data: {
        id: 'u1',
        totp_secret: encryptSecret(secret),
        totp_verified_at: '2026-01-01T00:00:00Z',
        last_totp_step: null,
      },
    });

    const res = await POST(makeRequest({ token }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.next).toBe('/');
    // CAS step update must have been called
    expect(adminStepSelectMock).toHaveBeenCalled();
  });

  // ── Happy path: backup code ─────────────────────────────────────────────────

  it('accepts a backup code and marks it used', async () => {
    const secret = generateTotpSecret();
    const plain = 'ABCD1234';
    const hash = await hashBackupCode(plain);

    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValue({
      data: {
        id: 'u1',
        totp_secret: encryptSecret(secret),
        totp_verified_at: '2026-01-01T00:00:00Z',
        last_totp_step: null,
      },
    });
    backupListMock.mockResolvedValue({ data: [{ id: 'bc1', code_hash: hash }] });
    // CAS succeeds — returns one row
    backupUpdateMock.mockResolvedValue({ data: [{ id: 'bc1' }], error: null });

    const res = await POST(makeRequest({ backupCode: plain }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(backupUpdateMock).toHaveBeenCalled();
    // last_login_at update must also be called
    expect(adminLoginEqMock).toHaveBeenCalled();
  });

  // ── Wrong TOTP ─────────────────────────────────────────────────────────────

  it('rejects wrong TOTP with 400 invalid_token', async () => {
    const secret = generateTotpSecret();

    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValue({
      data: {
        id: 'u1',
        totp_secret: encryptSecret(secret),
        totp_verified_at: '2026-01-01T00:00:00Z',
        last_totp_step: null,
      },
    });

    const res = await POST(makeRequest({ token: '000000' }));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error?.code).toBe('invalid_token');
    // Step update must NOT be called on failure
    expect(adminStepSelectMock).not.toHaveBeenCalled();
  });

  // ── No session ─────────────────────────────────────────────────────────────

  it('returns 401 with no session', async () => {
    getUserMock.mockResolvedValue({ data: { user: null } });

    const res = await POST(makeRequest({ token: '123456' }));
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error?.code).toBe('unauthorized');
  });

  // ── D8: Replay attack ──────────────────────────────────────────────────────

  it('rejects TOTP replay: second call with same token → 400 invalid_token', async () => {
    const secret = generateTotpSecret();
    const { TOTP, Secret: OTPSecret } = await import('otpauth');
    const token = new TOTP({ secret: OTPSecret.fromBase32(secret), digits: 6, period: 30 }).generate();
    const encryptedSecret = encryptSecret(secret);

    // Compute the expected step so we can simulate last_totp_step persisting
    const { verifyTotpStep } = await import('@/lib/auth/totp');
    const expectedStep = verifyTotpStep(secret, token);
    expect(expectedStep).not.toBeNull();

    // First call: no last_totp_step → success
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValueOnce({
      data: {
        id: 'u1',
        totp_secret: encryptedSecret,
        totp_verified_at: '2026-01-01T00:00:00Z',
        last_totp_step: null,
      },
    });
    // CAS wins on first call
    adminStepSelectMock.mockResolvedValueOnce({ data: [{ id: 'u1' }], error: null });

    const res1 = await POST(makeRequest({ token }));
    expect(res1.status).toBe(200);

    // Fix 3: tightened assertion — the update() arg capture must contain last_totp_step.
    // adminUpdateCapture is called with the object passed to .update(obj).
    expect(adminUpdateCapture).toHaveBeenCalledWith(
      expect.objectContaining({ last_totp_step: expect.any(Number) }),
    );
    const stepCall = adminUpdateCapture.mock.calls.find(
      (c) => typeof c[0]?.last_totp_step === 'number',
    );
    expect(stepCall).toBeDefined();
    const persistedStep = stepCall![0].last_totp_step as number;
    expect(persistedStep).toBeGreaterThan(0);
    // The persisted step must match what verifyTotpStep computed
    expect(persistedStep).toBe(expectedStep);

    // Second call: same token, but now last_totp_step is set to the used step
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValueOnce({
      data: {
        id: 'u1',
        totp_secret: encryptedSecret,
        totp_verified_at: '2026-01-01T00:00:00Z',
        last_totp_step: persistedStep, // step already used
      },
    });

    const res2 = await POST(makeRequest({ token }));
    const json2 = await res2.json();

    expect(res2.status).toBe(400);
    expect(json2.error?.code).toBe('invalid_token');
  });

  // ── Fix 4: TOTP step-update failure → 500 ─────────────────────────────────

  it('rejects when last_totp_step update fails → 500 internal', async () => {
    const secret = generateTotpSecret();
    const { TOTP, Secret } = await import('otpauth');
    const token = new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30 }).generate();

    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValue({
      data: {
        id: 'u1',
        totp_secret: encryptSecret(secret),
        totp_verified_at: '2026-01-01T00:00:00Z',
        last_totp_step: null,
      },
    });
    // Step CAS returns a DB error
    adminStepSelectMock.mockResolvedValueOnce({ data: null, error: { message: 'db down' } });

    const res = await POST(makeRequest({ token }));
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.error?.code).toBe('internal');
    // Must not have cleared pending_totp or audited success
    expect(auditInsertMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ action: 'login.success' }),
    );
  });

  // ── Fix 4 (optional): TOTP step CAS race-lost → 400 ──────────────────────

  it('rejects when step CAS returns 0 rows (race lost) → 400 invalid_token', async () => {
    const secret = generateTotpSecret();
    const { TOTP, Secret } = await import('otpauth');
    const token = new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30 }).generate();

    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    adminSelectMock.mockResolvedValue({
      data: {
        id: 'u1',
        totp_secret: encryptSecret(secret),
        totp_verified_at: '2026-01-01T00:00:00Z',
        last_totp_step: null,
      },
    });
    // CAS lost the race — 0 rows updated
    adminStepSelectMock.mockResolvedValueOnce({ data: [], error: null });

    const res = await POST(makeRequest({ token }));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error?.code).toBe('invalid_token');
    // Must not audit success
    expect(auditInsertMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ action: 'login.success' }),
    );
  });

  // ── D8: Bad input format ───────────────────────────────────────────────────

  it('bad input format (5-digit token) → 400 bad_request, no DB touched', async () => {
    const res = await POST(makeRequest({ token: 'abc12' }));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error?.code).toBe('bad_request');
    // No DB calls should be made before validation fails
    expect(adminSelectMock).not.toHaveBeenCalled();
    expect(getUserMock).not.toHaveBeenCalled();
  });

  // ── D8: Cross-origin ───────────────────────────────────────────────────────

  it('cross-origin POST → 403 forbidden, no session checked', async () => {
    const res = await POST(
      makeRequest({ token: '123456' }, { origin: 'http://evil.example.com' }),
    );
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error?.code).toBe('forbidden');
    expect(getUserMock).not.toHaveBeenCalled();
    expect(adminSelectMock).not.toHaveBeenCalled();
  });

  // ── D8: Admin row missing ──────────────────────────────────────────────────

  it('admin row not found → 400 bad_state', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'u1' } } });
    // getUser returns a user but adminSelectMock returns null data
    adminSelectMock.mockResolvedValue({ data: null });

    const res = await POST(makeRequest({ token: '123456' }));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error?.code).toBe('bad_state');
  });
});
