import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';

// Stub Supabase before anything imports it — buildApp and the route both call getSupabase().
vi.mock('../../src/config/database.js', () => {
  const builder: Record<string, any> = {};
  builder.select = vi.fn().mockReturnValue(builder);
  builder.order = vi.fn().mockResolvedValue({ data: [], error: null });
  builder.range = vi.fn().mockResolvedValue({ data: [], count: 0, error: null });
  builder.eq = vi.fn().mockReturnValue(builder);
  builder.maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
  builder.single = vi.fn().mockResolvedValue({ data: null, error: null });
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

describe('GET /v1/dao/council/members', () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>;
  beforeAll(async () => {
    app = await buildTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('returns list of council members', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/dao/council/members' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toHaveProperty('rows');
    expect(Array.isArray(body.rows)).toBe(true);
  });
});
