import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';

// Stub Supabase before anything imports it — buildApp and the route both call getSupabase().
vi.mock('../../src/config/database.js', () => {
  const builder: Record<string, any> = {};
  builder.select = vi.fn().mockReturnValue(builder);
  builder.order = vi.fn().mockReturnValue(builder);
  builder.range = vi.fn().mockResolvedValue({ data: [], count: 0, error: null });
  builder.eq = vi.fn().mockReturnValue(builder);
  builder.single = vi.fn().mockResolvedValue({ data: null, error: null });
  const supabase = {
    from: vi.fn().mockReturnValue(builder),
  };
  return {
    getSupabase: vi.fn().mockReturnValue(supabase),
  };
});

// Stub Redis — ioredis would otherwise linger on process.
vi.mock('../../src/config/redis.js', () => {
  const fakeRedis: Record<string, any> = {
    call: vi.fn(),
    quit: vi.fn().mockResolvedValue(undefined),
    on: vi.fn(),
    once: vi.fn(),
    status: 'ready',
  };
  // @fastify/rate-limit calls defineCommand('rateLimit', {...}) to register a Lua
  // script as a method on the client. Emulate that: expose `rateLimit(...args, cb)`
  // that resolves with [current, ttl].
  fakeRedis.defineCommand = vi.fn((name: string) => {
    fakeRedis[name] = vi.fn((...args: any[]) => {
      const cb = args[args.length - 1];
      if (typeof cb === 'function') cb(null, [1, 60000]);
    });
  });
  return {
    getRedis: vi.fn().mockReturnValue(fakeRedis),
    closeRedis: vi.fn().mockResolvedValue(undefined),
  };
});

import { buildTestApp } from '../helpers/buildTestApp.js';

describe('GET /v1/dao/proposals', () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>;
  beforeAll(async () => {
    app = await buildTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('returns paginated rows from dao_proposals', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/dao/proposals?page=1&pageSize=10' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toHaveProperty('rows');
    expect(body).toHaveProperty('total');
    expect(Array.isArray(body.rows)).toBe(true);
  });
});
