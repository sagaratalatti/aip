import type { FastifyInstance } from 'fastify';
import { challengeRoute } from './challenge.js';
import { verifyRoute } from './verify.js';

export async function authRoutes(app: FastifyInstance) {
  await challengeRoute(app);
  await verifyRoute(app);
}
