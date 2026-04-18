import type { FastifyInstance } from 'fastify';
import { createAgentRoute } from './create.js';
import { getAgentRoute } from './get.js';
import { listAgentsByOwnerRoute } from './listByOwner.js';
import { reputationRoute } from './reputation.js';
import { activityRoute } from './activity.js';
import { signRoutes } from './sign.js';
import { kycRoutes } from './kyc.js';
import { statsRoute } from './stats.js';
import { listAllRoute } from './listAll.js';

export async function agentRoutes(app: FastifyInstance) {
  await statsRoute(app);
  await listAllRoute(app);
  await listAgentsByOwnerRoute(app);
  await createAgentRoute(app);
  await getAgentRoute(app);
  await reputationRoute(app);
  await activityRoute(app);
  await signRoutes(app);
  await kycRoutes(app);
}
