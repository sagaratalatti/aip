import { vi } from 'vitest';

/**
 * Stubs the Redis client module so tests don't open a real ioredis connection.
 *
 * @fastify/rate-limit calls defineCommand('rateLimit', {...}) at plugin
 * registration to install a Lua script as a method on the client. We emulate
 * that by attaching a dynamic method per `defineCommand` call that resolves
 * via callback with [current, ttl_ms].
 *
 * IMPORTANT: Vitest hoists `vi.mock(...)` to the top of the file even when
 * wrapped in a function call. The CALLER must invoke `mockRedis()` at the
 * module top level (not inside `describe`/`beforeAll`) and BEFORE any import
 * that pulls in `src/config/redis.js`.
 *
 * The relative path `../../src/config/redis.js` is resolved from the test
 * file that calls `vi.mock`. Coupled to tests at depth `tests/<subdir>/`
 * (e.g. `tests/dao/x.test.ts`).
 */
export function mockRedis() {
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
}
