import { buildApp } from './app.js';
import { closeRedis } from './config/redis.js';
import type { Env } from './config/env.js';

const config: Env = {
  API_PORT: Number(process.env.API_PORT) || 3001,
  API_HOST: process.env.API_HOST || '0.0.0.0',
  API_CORS_ORIGIN: process.env.API_CORS_ORIGIN || 'http://localhost:3000',
  NODE_ENV: process.env.NODE_ENV || 'development',
  CHAIN_ID: Number(process.env.CHAIN_ID) || 31337,
  RPC_URL: process.env.RPC_URL || 'http://127.0.0.1:8545',
  DEPLOYER_PRIVATE_KEY: process.env.DEPLOYER_PRIVATE_KEY,
  SUPABASE_URL: process.env.SUPABASE_URL || 'http://localhost:54321',
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || '',
  SUPABASE_SERVICE_KEY: process.env.SUPABASE_SERVICE_KEY || '',
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
  PINATA_API_KEY: process.env.PINATA_API_KEY,
  PINATA_SECRET_KEY: process.env.PINATA_SECRET_KEY,
  PINATA_GATEWAY_URL: process.env.PINATA_GATEWAY_URL,
  LIT_NETWORK: process.env.LIT_NETWORK || 'datil-dev',
  DAO_GOVERNOR_ADDRESS: process.env.DAO_GOVERNOR_ADDRESS,
  DAO_TOKEN_ADDRESS: process.env.DAO_TOKEN_ADDRESS,
  DAO_COUNCIL_ADDRESS: process.env.DAO_COUNCIL_ADDRESS,
  DAO_TIMELOCK_ADDRESS: process.env.DAO_TIMELOCK_ADDRESS,
  DAO_INDEX_INTERVAL_MS: Number(process.env.DAO_INDEX_INTERVAL_MS) || 5000,
  DAO_INDEX_BATCH_SIZE: Number(process.env.DAO_INDEX_BATCH_SIZE) || 500,
  DAO_REORG_DEPTH: Number(process.env.DAO_REORG_DEPTH) || 12,
  FEE_COLLECTOR_ADDRESS: process.env.FEE_COLLECTOR_ADDRESS,
  AGENT_RANK_ADDRESS: process.env.AGENT_RANK_ADDRESS,
  AGENT_LIFECYCLE_ADDRESS: process.env.AGENT_LIFECYCLE_ADDRESS,
  AGENT_REGISTRY_ADDRESS: process.env.AGENT_REGISTRY_ADDRESS,
};

async function main() {
  const app = await buildApp(config);

  try {
    await app.listen({ port: config.API_PORT, host: config.API_HOST });
    console.log(`AIP API server running on http://${config.API_HOST}:${config.API_PORT}`);
    console.log(`API docs available at http://${config.API_HOST}:${config.API_PORT}/docs`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }

  const shutdown = async () => {
    await app.close();
    await closeRedis();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();
