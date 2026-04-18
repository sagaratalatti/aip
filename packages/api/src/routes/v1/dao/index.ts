import type { FastifyInstance } from 'fastify';
import { proposalsRoutes } from './proposals.js';
import { disputesRoutes } from './disputes.js';
import { councilRoutes } from './council.js';

export async function daoRoutes(app: FastifyInstance) {
  await app.register(proposalsRoutes);
  await app.register(disputesRoutes);
  await app.register(councilRoutes);
  // Task 9 registers more here.
}
