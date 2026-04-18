import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Stub viem's createPublicClient so the health route's getBlockNumber() returns a known head.
// Partial mock — we still want the rest of viem's exports (http, etc.) to work normally.
vi.mock('viem', async () => {
  const actual = await vi.importActual<typeof import('viem')>('viem');
  return {
    ...actual,
    createPublicClient: vi.fn().mockReturnValue({
      getBlockNumber: vi.fn().mockResolvedValue(100n),
    }),
  };
});

// Supabase stub — different tests want different `data` shapes from
// .from('dao_indexer_state').select('stream, last_block'), so we mutate
// `currentRows` in each test before calling the route.
let currentRows: Array<{ stream: string; last_block: number }> = [];
vi.mock('../../src/config/database.js', () => {
  const builder: Record<string, any> = {};
  builder.select = vi.fn().mockImplementation(() => {
    return Promise.resolve({ data: currentRows, error: null });
  });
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

describe('GET /v1/dao/health', () => {
  let app: Awaited<ReturnType<typeof buildTestApp>>;
  beforeEach(async () => {
    app = await buildTestApp();
  });
  afterEach(async () => {
    await app.close();
  });

  it('returns lag=head when indexer_state is empty', async () => {
    currentRows = [];
    const res = await app.inject({ method: 'GET', url: '/v1/dao/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.chainHeadBlock).toBe(100);
    expect(body.lastIndexedBlock).toBe(0);
    expect(body.lagBlocks).toBe(100);
    expect(body.streams).toEqual([]);
  });

  it('returns min last_block across streams when populated', async () => {
    currentRows = [
      { stream: 'a', last_block: 95 },
      { stream: 'b', last_block: 80 },
      { stream: 'c', last_block: 99 },
    ];
    const res = await app.inject({ method: 'GET', url: '/v1/dao/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.chainHeadBlock).toBe(100);
    expect(body.lastIndexedBlock).toBe(80);
    expect(body.lagBlocks).toBe(20);
    expect(body.streams.length).toBe(3);
  });
});
