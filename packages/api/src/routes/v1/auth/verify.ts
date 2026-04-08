import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';

const VerifyBody = Type.Object({
  message: Type.String(),
  signature: Type.String(),
  nonce: Type.String(),
});

export async function verifyRoute(app: FastifyInstance) {
  app.post(
    '/siwa/verify',
    {
      schema: {
        description: 'Verify a SIWA authentication signature',
        tags: ['auth'],
        body: VerifyBody,
      },
    },
    async (request, reply) => {
      const { message, signature, nonce } = request.body as {
        message: string;
        signature: string;
        nonce: string;
      };

      const result = await app.siwaService.verifySignature({
        message,
        signature: signature as `0x${string}`,
        nonce,
      });

      return reply.send({
        valid: result.valid,
        agentDID: result.agentDID,
        address: result.address,
        capabilities: result.capabilities,
      });
    },
  );
}
