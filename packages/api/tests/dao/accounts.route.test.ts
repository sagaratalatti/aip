import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';

// Stub Supabase before anything imports it — buildApp and the route both call getSupabase().
vi.mock('../../src/config/database.js', () => {
  const builder: Record<string, any> = {};
  builder.select = vi.fn().mockReturnValue(builder);
  builder.eq = vi.fn().mockReturnValue(builder);
  builder.limit = vi.fn().mockResolvedValue({ data: [], error: null });
  builder.maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
  const supabase = {
    from: vi.fn().mockReturnValue(builder),
  };
  return {
    getSupabase: vi.fn().mockReturnValue(supabase),
  };
});

// Stub Redis — ioredis would otherwise linger on process.
import { mockRedis } from '../helpers/mockRedis.js';
mockRedis();

import { buildTestApp } from '../helpers/buildTestApp.js';

describe('GET /v1/dao/accounts/:address', () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>;
  beforeAll(async () => {
    app = await buildTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('returns account activity shape', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/dao/accounts/0x0000000000000000000000000000000000000abc' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toHaveProperty('proposals');
    expect(body).toHaveProperty('votes');
    expect(body).toHaveProperty('delegation');
    expect(body).toHaveProperty('councilMember');
    expect(Array.isArray(body.proposals)).toBe(true);
    expect(Array.isArray(body.votes)).toBe(true);
  });
});
