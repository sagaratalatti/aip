import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';

const TrustPathQuery = Type.Object({
  from: Type.String({ pattern: '^0x[a-fA-F0-9]{64}$' }),
  to: Type.String({ pattern: '^0x[a-fA-F0-9]{64}$' }),
});

export async function trustPathRoute(app: FastifyInstance) {
  app.get<{ Querystring: { from: string; to: string } }>(
    '/trust-path',
    {
      schema: {
        description: 'Compute trust path between two agents',
        tags: ['graph'],
        querystring: TrustPathQuery,
      },
    },
    async (request, reply) => {
      const { from, to } = request.query;
      const result = await app.graphService.computeTrustPath(from, to);
      if (!result) {
        return reply.status(404).send({
          error: { code: 'TRUST_PATH_NOT_FOUND', message: 'No trust path found between agents' },
        });
      }
      return result;
    },
  );
}
