import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';

const ChallengeBody = Type.Object({
  domain: Type.String(),
  agentDID: Type.String(),
  capabilities: Type.Array(Type.String()),
});

export async function challengeRoute(app: FastifyInstance) {
  app.post(
    '/siwa/challenge',
    {
      schema: {
        description: 'Generate a SIWA authentication challenge',
        tags: ['auth'],
        body: ChallengeBody,
      },
    },
    async (request, reply) => {
      const { domain, agentDID, capabilities } = request.body as {
        domain: string;
        agentDID: string;
        capabilities: string[];
      };

      const result = await app.siwaService.createChallenge({
        domain,
        agentDID,
        capabilities,
      });

      return reply.send(result);
    },
  );
}
