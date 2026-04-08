import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'crypto';

/**
 * Request ID middleware.
 * Generates a unique request ID for tracing and includes it in the response.
 */
export function registerRequestId(app: FastifyInstance) {
  app.addHook('onRequest', async (request, reply) => {
    const requestId = (request.headers['x-request-id'] as string) || randomUUID();
    reply.header('X-Request-ID', requestId);
  });
}
