import type { FastifyInstance } from 'fastify';

/**
 * Security headers middleware.
 * Sets standard security headers on all responses.
 */
export function registerSecurityHeaders(app: FastifyInstance) {
  app.addHook('onSend', async (_request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('X-XSS-Protection', '0'); // Modern approach: CSP instead
    reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    reply.header('Cache-Control', 'no-store');
    reply.header('Pragma', 'no-cache');
    // Remove server identification
    reply.removeHeader('X-Powered-By');
  });
}
