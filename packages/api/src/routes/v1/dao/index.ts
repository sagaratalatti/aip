import type { FastifyInstance } from 'fastify';
import { proposalsRoutes } from './proposals.js';

export async function daoRoutes(app: FastifyInstance) {
  await app.register(proposalsRoutes);
  // Tasks 8–9 register more here.
}
