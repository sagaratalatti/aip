import { buildApp } from '../../src/app.js';
import type { Env } from '../../src/config/env.js';

/**
 * Builds a Fastify app for integration tests.
 *
 * Leaves DAO_* contract addresses undefined so the DaoIndexer startup path
 * is skipped (the routes still register unconditionally).
 *
 * Tests that hit Supabase should mock `getSupabase` via `vi.mock` at the top
 * of their test file — we wire real URLs/keys here but never hit them.
 */
export async function buildTestApp(overrides: Partial<Env> = {}) {
  const config: Env = {
    API_PORT: 3001,
    API_HOST: '127.0.0.1',
    API_CORS_ORIGIN: 'http://localhost:3000',
    NODE_ENV: 'test',
    CHAIN_ID: 31337,
    RPC_URL: 'http://127.0.0.1:8545',
    DEPLOYER_PRIVATE_KEY: undefined,
    SUPABASE_URL: 'http://localhost:54321',
    SUPABASE_ANON_KEY: 'test-anon',
    SUPABASE_SERVICE_KEY: 'test-service',
    REDIS_URL: 'redis://localhost:6379',
    PINATA_API_KEY: undefined,
    PINATA_SECRET_KEY: undefined,
    PINATA_GATEWAY_URL: undefined,
    LIT_NETWORK: 'datil-dev',
    DAO_GOVERNOR_ADDRESS: undefined,
    DAO_TOKEN_ADDRESS: undefined,
    DAO_COUNCIL_ADDRESS: undefined,
    DAO_TIMELOCK_ADDRESS: undefined,
    DAO_INDEX_INTERVAL_MS: 5000,
    DAO_INDEX_BATCH_SIZE: 500,
    DAO_REORG_DEPTH: 12,
    ...overrides,
  };
  return buildApp(config);
}
