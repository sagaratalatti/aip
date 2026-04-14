import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { AgentResponse, ErrorResponse } from '../../../types/api.js';

const QuerySchema = Type.Object({
  owner: Type.String({ minLength: 8 }),
  offset: Type.Optional(Type.Number({ minimum: 0, default: 0 })),
  limit: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 20 })),
});

const ResponseSchema = Type.Object({
  agents: Type.Array(AgentResponse),
  total: Type.Number(),
  offset: Type.Number(),
  limit: Type.Number(),
});

export async function listAgentsByOwnerRoute(app: FastifyInstance) {
  app.get<{ Querystring: { owner: string; offset?: number; limit?: number } }>(
    '/',
    {
      schema: {
        description: 'List agents by owner DID',
        tags: ['agents'],
        querystring: QuerySchema,
        response: {
          200: ResponseSchema,
          400: ErrorResponse,
        },
      },
    },
    async (request, reply) => {
      const { owner, offset = 0, limit = 20 } = request.query;
      const result = await app.agentService.getAgentsByOwner(owner, offset, limit);

      return reply.send({
        agents: result.items.map((agent) => ({
          ...agent,
          tokenId: agent.tokenId.toString(),
        })),
        total: result.total,
        offset: result.offset,
        limit: result.limit,
      });
    },
  );
}
