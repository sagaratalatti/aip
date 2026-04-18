import type { FastifyInstance } from 'fastify';
import { proposalsRoutes } from './proposals.js';
import { disputesRoutes } from './disputes.js';
import { councilRoutes } from './council.js';
import { treasuryRoutes } from './treasury.js';
import { delegatesRoutes } from './delegates.js';
import { accountsRoutes } from './accounts.js';
import { statsRoutes } from './stats.js';
import { healthRoutes } from './health.js';

export async function daoRoutes(app: FastifyInstance) {
  await app.register(proposalsRoutes);
  await app.register(disputesRoutes);
  await app.register(councilRoutes);
  await app.register(treasuryRoutes);
  await app.register(delegatesRoutes);
  await app.register(accountsRoutes);
  await app.register(statsRoutes);
  await app.register(healthRoutes);
}
