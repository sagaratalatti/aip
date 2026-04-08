import type { FastifyInstance } from 'fastify';
import { FingerprintParam, AgentResponse, ErrorResponse } from '../../../types/api.js';

export async function getAgentRoute(app: FastifyInstance) {
  app.get<{ Params: { fingerprint: string } }>(
    '/:fingerprint',
    {
      schema: {
        description: 'Get agent details by fingerprint',
        tags: ['agents'],
        params: FingerprintParam,
        response: {
          200: AgentResponse,
          404: ErrorResponse,
        },
      },
    },
    async (request, reply) => {
      const agent = await app.agentService.getAgent(request.params.fingerprint);
      return reply.send({
        ...agent,
        tokenId: agent.tokenId.toString(),
      });
    },
  );
}
