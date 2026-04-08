import type { FastifyInstance } from 'fastify';
import { connectionsRoute } from './connections.js';
import { trustPathRoute } from './trustPath.js';

export async function graphRoutes(app: FastifyInstance) {
  await connectionsRoute(app);
  await trustPathRoute(app);
}
