import type { FastifyInstance } from 'fastify';
import { kycVerifyRoutes } from './verify.js';
import { kycStakeRoutes } from './stake.js';

export async function kycRoutes(app: FastifyInstance) {
  await app.register(kycVerifyRoutes);
  await app.register(kycStakeRoutes);
}
