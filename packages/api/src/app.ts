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
import { SIWAService } from './services/SIWAService.js';
import { ReputationService } from './services/ReputationService.js';
import { GraphService } from './services/GraphService.js';
import { MpcService } from './services/MpcService.js';
import { KycService } from './services/KycService.js';
import { SessionRepository } from './repositories/SessionRepository.js';
import { agentRoutes } from './routes/v1/agents/index.js';
import { authRoutes } from './routes/v1/auth/index.js';
import { graphRoutes } from './routes/v1/graph/index.js';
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
    origin: config.API_CORS_ORIGIN.split(','),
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
  const agentService = new AgentService(agentRepo, cacheRepo, fingerprintService, ipfsService);
  const siwaService = new SIWAService(nonceRepo, config.CHAIN_ID);
  const sessionRepo = new SessionRepository(redis);
  const reputationService = new ReputationService(supabase, cacheRepo);
  const graphService = new GraphService(supabase, cacheRepo);
  const mpcService = new MpcService(config.LIT_NETWORK);
  await mpcService.initialize();
  const kycService = new KycService(supabase, cacheRepo);

  // Decorate services
  app.decorate('agentService', agentService);
  app.decorate('nonceRepo', nonceRepo);
  app.decorate('siwaService', siwaService);
  app.decorate('sessionRepo', sessionRepo);
  app.decorate('reputationService', reputationService);
  app.decorate('graphService', graphService);
  app.decorate('mpcService', mpcService);
  app.decorate('kycService', kycService);

  // Register routes
  await app.register(agentRoutes, { prefix: '/v1/agents' });
  await app.register(authRoutes, { prefix: '/v1/auth' });
  await app.register(graphRoutes, { prefix: '/v1/graph' });

  // Health check
  app.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));

  return app;
}
