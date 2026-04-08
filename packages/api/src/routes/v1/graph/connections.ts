import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';

const ConnectionsParams = Type.Object({
  fingerprint: Type.String({ pattern: '^0x[a-fA-F0-9]{64}$' }),
});

const ConnectionsQuery = Type.Object({
  depth: Type.Optional(Type.Number({ minimum: 1, maximum: 3, default: 1 })),
});

export async function connectionsRoute(app: FastifyInstance) {
  app.get<{ Params: { fingerprint: string }; Querystring: { depth?: number } }>(
    '/:fingerprint/connections',
    {
      schema: {
        description: "Get an agent's graph connections",
        tags: ['graph'],
        params: ConnectionsParams,
        querystring: ConnectionsQuery,
      },
    },
    async (request) => {
      const { fingerprint } = request.params;
      const depth = request.query.depth || 1;
      return app.graphService.getConnections(fingerprint, depth);
    },
  );
}
