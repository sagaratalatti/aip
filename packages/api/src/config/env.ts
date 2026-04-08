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
});

export type Env = Static<typeof EnvSchema>;
