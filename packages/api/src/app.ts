import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { getSupabase } from './config/database.js';
import { getRedis } from './config/redis.js';
import { AgentRepository } from './repositories/AgentRepository.js';
import { CacheRepository } from './repositories/CacheRepository.js';
import { NonceRepository } from './repositories/NonceRepository.js';
import { AgentService } from './services/AgentService.js';
import { FingerprintService } from './services/FingerprintService.js';
import { IpfsService } from './services/IpfsService.js';
import { createClients } from './config/chains.js';
import { CONTRACT_ADDRESSES } from '@aip/shared';
import { SIWAService } from './services/SIWAService.js';
import { ReputationService } from './services/ReputationService.js';
import { GraphService } from './services/GraphService.js';
import { MpcService } from './services/MpcService.js';
import { KycService } from './services/KycService.js';
import { OnChainKYCService } from './services/OnChainKYCService.js';
import { SessionRepository } from './repositories/SessionRepository.js';
import { DaoIndexer } from './services/DaoIndexer.js';
import { createPublicClient, http } from 'viem';
import { agentRoutes } from './routes/v1/agents/index.js';
import { authRoutes } from './routes/v1/auth/index.js';
import { graphRoutes } from './routes/v1/graph/index.js';
import { kycRoutes } from './routes/v1/kyc/index.js';
import { daoRoutes } from './routes/v1/dao/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import { registerSecurityHeaders } from './middleware/securityHeaders.js';
import { registerRequestId } from './middleware/requestId.js';
import type { Env } from './config/env.js';

// Extend Fastify types
declare module 'fastify' {
  interface FastifyInstance {
    config: Env;
    agentService: AgentService;
    nonceRepo: NonceRepository;
    siwaService: SIWAService;
    sessionRepo: SessionRepository;
    reputationService: ReputationService;
    graphService: GraphService;
    mpcService: MpcService;
    kycService: KycService;
    onChainKycService: OnChainKYCService;
    kycContractAddress?: string;
    daoIndexer?: DaoIndexer;
  }
}

export async function buildApp(config: Env) {
  const app = Fastify({
    logger: {
      level: config.NODE_ENV === 'development' ? 'debug' : 'info',
      transport:
        config.NODE_ENV === 'development'
          ? { target: 'pino-pretty', options: { colorize: true } }
          : undefined,
    },
  });

  // Decorate config
  app.decorate('config', config);

  // Error handler
  app.setErrorHandler(errorHandler);

  // Security middleware
  registerSecurityHeaders(app);
  registerRequestId(app);

  // CORS
  await app.register(cors, {
    origin: [...config.API_CORS_ORIGIN.split(','), 'http://localhost:3004'],
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  });

  // Rate limiting
  const redis = getRedis(config.REDIS_URL);
  await app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
    redis,
  });

  // Swagger
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'AIP - Agent Identity Protocol API',
        description: 'REST API for the Agent Identity Protocol',
        version: '1.0.0',
      },
      tags: [
        { name: 'agents', description: 'Agent management' },
        { name: 'auth', description: 'SIWA authentication' },
        { name: 'graph', description: 'Agent graph queries' },
        { name: 'kyc', description: 'KYC verification and staking' },
        { name: 'dao', description: 'DAO governance (proposals, disputes, council, treasury, delegates)' },
      ],
    },
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
  });

  // Initialize services
  const supabase = getSupabase(config.SUPABASE_URL, config.SUPABASE_SERVICE_KEY);
  const agentRepo = new AgentRepository(supabase);
  const cacheRepo = new CacheRepository(redis);
  const nonceRepo = new NonceRepository(redis);
  const fingerprintService = new FingerprintService();
  const ipfsService = new IpfsService(
    config.PINATA_API_KEY,
    config.PINATA_SECRET_KEY,
    config.PINATA_GATEWAY_URL,
  );
  // Initialize viem clients for on-chain interactions
  const chainKeyMap: Record<number, keyof typeof CONTRACT_ADDRESSES> = {
    42161: 'arbitrumOne',
    421614: 'arbitrumSepolia',
    84532: 'baseSepolia',
    31337: 'localhost',
  };
  const chainKey = chainKeyMap[config.CHAIN_ID];
  const contracts = chainKey ? CONTRACT_ADDRESSES[chainKey] : undefined;
  const { publicClient, walletClient } = createClients(
    config.CHAIN_ID,
    config.RPC_URL,
    config.DEPLOYER_PRIVATE_KEY,
  );

  const registryAddress = contracts?.agentRegistry !== '0x0000000000000000000000000000000000000000'
    ? contracts?.agentRegistry
    : undefined;

  if (registryAddress && walletClient) {
    app.log.info(
      { chain: config.CHAIN_ID, registry: registryAddress },
      'On-chain agent registration enabled',
    );
  } else {
    app.log.warn('On-chain agent registration disabled (no wallet or no deployed contracts)');
  }

  const graphService = new GraphService(supabase, cacheRepo);

  const agentService = new AgentService(
    agentRepo, cacheRepo, fingerprintService, ipfsService, graphService,
    publicClient, walletClient, registryAddress,
  );
  const siwaService = new SIWAService(nonceRepo, config.CHAIN_ID);
  const sessionRepo = new SessionRepository(redis);
  const reputationService = new ReputationService(supabase, cacheRepo);
  const mpcService = new MpcService(config.LIT_NETWORK);
  await mpcService.initialize();
  const kycService = new KycService(supabase, cacheRepo);

  // On-chain KYC service
  const kycContractAddress = contracts?.agentKYC as `0x${string}` | undefined;
  const onChainKycService = new OnChainKYCService(agentRepo, publicClient, walletClient, kycContractAddress);

  // Decorate services
  app.decorate('agentService', agentService);
  app.decorate('nonceRepo', nonceRepo);
  app.decorate('siwaService', siwaService);
  app.decorate('sessionRepo', sessionRepo);
  app.decorate('reputationService', reputationService);
  app.decorate('graphService', graphService);
  app.decorate('mpcService', mpcService);
  app.decorate('kycService', kycService);
  app.decorate('onChainKycService', onChainKycService);
  app.decorate('kycContractAddress', kycContractAddress);

  // DAO Indexer (gated on DAO contract addresses being configured)
  if (config.DAO_GOVERNOR_ADDRESS && config.DAO_TOKEN_ADDRESS && config.DAO_COUNCIL_ADDRESS) {
    const daoPublicClient = createPublicClient({ transport: http(config.RPC_URL) });
    const daoIndexer = new DaoIndexer({
      publicClient: daoPublicClient,
      supabase: getSupabase(config.SUPABASE_URL, config.SUPABASE_SERVICE_KEY),
      governorAddress: config.DAO_GOVERNOR_ADDRESS as `0x${string}`,
      tokenAddress: config.DAO_TOKEN_ADDRESS as `0x${string}`,
      councilAddress: config.DAO_COUNCIL_ADDRESS as `0x${string}`,
      knownAddresses: {
        feeCollector: config.FEE_COLLECTOR_ADDRESS as `0x${string}` | undefined,
        agentRank: config.AGENT_RANK_ADDRESS as `0x${string}` | undefined,
        agentLifecycle: config.AGENT_LIFECYCLE_ADDRESS as `0x${string}` | undefined,
        agentRegistry: config.AGENT_REGISTRY_ADDRESS as `0x${string}` | undefined,
        governor: config.DAO_GOVERNOR_ADDRESS as `0x${string}`,
      },
      batchSize: config.DAO_INDEX_BATCH_SIZE,
      reorgDepth: config.DAO_REORG_DEPTH,
    });
    void daoIndexer.start(config.DAO_INDEX_INTERVAL_MS);
    app.decorate('daoIndexer', daoIndexer);
  }

  // Register routes
  await app.register(agentRoutes, { prefix: '/v1/agents' });
  await app.register(authRoutes, { prefix: '/v1/auth' });
  await app.register(graphRoutes, { prefix: '/v1/graph' });
  await app.register(kycRoutes, { prefix: '/v1/kyc' });
  await app.register(daoRoutes, { prefix: '/v1/dao' });

  // Health check
  app.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));

  return app;
}
