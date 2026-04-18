import { Type, Static } from '@sinclair/typebox';

export const EnvSchema = Type.Object({
  // Server
  API_PORT: Type.Number({ default: 3001 }),
  API_HOST: Type.String({ default: '0.0.0.0' }),
  API_CORS_ORIGIN: Type.String({ default: 'http://localhost:3000' }),
  NODE_ENV: Type.String({ default: 'development' }),

  // Chain
  CHAIN_ID: Type.Number({ default: 31337 }),
  RPC_URL: Type.String({ default: 'http://127.0.0.1:8545' }),
  DEPLOYER_PRIVATE_KEY: Type.Optional(Type.String()),

  // Supabase
  SUPABASE_URL: Type.String({ default: 'http://localhost:54321' }),
  SUPABASE_ANON_KEY: Type.String({ default: '' }),
  SUPABASE_SERVICE_KEY: Type.String({ default: '' }),

  // Redis
  REDIS_URL: Type.String({ default: 'redis://localhost:6379' }),

  // IPFS
  PINATA_API_KEY: Type.Optional(Type.String()),
  PINATA_SECRET_KEY: Type.Optional(Type.String()),
  PINATA_GATEWAY_URL: Type.Optional(Type.String()),

  // Lit Protocol
  LIT_NETWORK: Type.String({ default: 'datil-dev' }),

  // DAO
  DAO_GOVERNOR_ADDRESS: Type.Optional(Type.String()),
  DAO_TOKEN_ADDRESS: Type.Optional(Type.String()),
  DAO_COUNCIL_ADDRESS: Type.Optional(Type.String()),
  DAO_TIMELOCK_ADDRESS: Type.Optional(Type.String()),
  DAO_INDEX_INTERVAL_MS: Type.Number({ default: 5000 }),
  DAO_INDEX_BATCH_SIZE: Type.Number({ default: 500 }),
  DAO_REORG_DEPTH: Type.Number({ default: 12 }),

  // Protocol contracts (consumed by DaoIndexer.knownAddresses for template detection)
  FEE_COLLECTOR_ADDRESS: Type.Optional(Type.String()),
  AGENT_RANK_ADDRESS: Type.Optional(Type.String()),
  AGENT_LIFECYCLE_ADDRESS: Type.Optional(Type.String()),
  AGENT_REGISTRY_ADDRESS: Type.Optional(Type.String()),
});

export type Env = Static<typeof EnvSchema>;
