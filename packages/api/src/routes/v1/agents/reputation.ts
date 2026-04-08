import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';

const ReputationParams = Type.Object({
  fingerprint: Type.String({ pattern: '^0x[a-fA-F0-9]{64}$' }),
});

export async function reputationRoute(app: FastifyInstance) {
  app.get<{ Params: { fingerprint: string } }>(
    '/:fingerprint/reputation',
    {
      schema: {
        description: "Get an agent's reputation score",
        tags: ['agents'],
        params: ReputationParams,
      },
    },
    async (request) => {
      const { fingerprint } = request.params;
      return app.reputationService.getScore(fingerprint);
    },
  );
}
