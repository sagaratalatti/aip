import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';

// Stub Supabase before anything imports it — buildApp and the route both call getSupabase().
vi.mock('../../src/config/database.js', () => {
  const builder: Record<string, any> = {};
  builder.select = vi.fn().mockReturnValue(builder);
  builder.is = vi.fn().mockReturnValue(builder);
  // Both terminal shapes (bare .select(...) and .select(...).is(...)) await the builder.
  // Make the builder thenable so awaiting resolves to a count-only response.
  builder.then = (onFulfilled: any, onRejected: any) =>
    Promise.resolve({ count: 0, data: null, error: null }).then(onFulfilled, onRejected);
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

describe('GET /v1/dao/stats', () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>;
  beforeAll(async () => {
    app = await buildTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('returns zero-initialized counters', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/dao/stats' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toEqual({ totalProposals: 0, activeProposals: 0, councilSize: 0 });
  });
});
