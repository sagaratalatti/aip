import type { FastifyRequest, FastifyReply } from 'fastify';
import { ApiError } from '../utils/errors.js';

/**
 * API key authentication middleware.
 *
 * Reads the X-API-Key header and validates format.
 * Skips authentication for public routes (health, docs, auth challenges).
 */
export function apiKeyAuth(publicPaths: string[] = []) {
  const publicSet = new Set(publicPaths);

  return async function authenticate(request: FastifyRequest, _reply: FastifyReply) {
    // Skip for public paths
    const path = request.url.split('?')[0];
    if (publicSet.has(path) || path.startsWith('/docs') || path === '/health') {
      return;
    }

    const apiKey = request.headers['x-api-key'] as string | undefined;
    if (!apiKey) {
      throw ApiError.unauthorized('Missing API key');
    }

    if (!/^[a-zA-Z0-9_-]{32,128}$/.test(apiKey)) {
      throw ApiError.unauthorized('Invalid API key format');
    }
  };
}
