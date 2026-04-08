import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';

const SignParams = Type.Object({
  fingerprint: Type.String({ pattern: '^0x[a-fA-F0-9]{64}$' }),
});

const SignMessageBody = Type.Object({
  message: Type.String({ minLength: 1 }),
});

const SendTxBody = Type.Object({
  to: Type.String({ pattern: '^0x[a-fA-F0-9]{40}$' }),
  value: Type.Optional(Type.String()),
  data: Type.Optional(Type.String()),
});

export async function signRoutes(app: FastifyInstance) {
  // POST /v1/agents/:fingerprint/sign — Sign a message
  app.post<{ Params: { fingerprint: string }; Body: { message: string } }>(
    '/:fingerprint/sign',
    {
      schema: {
        description: 'Sign a message with agent MPC key',
        tags: ['agents'],
        params: SignParams,
        body: SignMessageBody,
      },
    },
    async (request) => {
      const { fingerprint } = request.params;
      const { message } = request.body;

      // Verify agent exists
      // Verify agent exists (throws if not found)
      await app.agentService.getAgent(fingerprint);

      const result = await app.mpcService.signMessage(fingerprint, message);
      return { signature: result.signature };
    },
  );

  // POST /v1/agents/:fingerprint/send-tx — Send a transaction
  app.post<{
    Params: { fingerprint: string };
    Body: { to: string; value?: string; data?: string };
  }>(
    '/:fingerprint/send-tx',
    {
      schema: {
        description: 'Send a transaction from agent TBA via MPC',
        tags: ['agents'],
        params: SignParams,
        body: SendTxBody,
      },
    },
    async (request) => {
      const { fingerprint } = request.params;
      const { to, value, data } = request.body;

      // Verify agent exists (throws if not found)
      await app.agentService.getAgent(fingerprint);

      const result = await app.mpcService.signTransaction(fingerprint, {
        to,
        value,
        data,
        chainId: app.config.CHAIN_ID,
      });

      return { signature: result.signature, publicKey: result.publicKey };
    },
  );
}
