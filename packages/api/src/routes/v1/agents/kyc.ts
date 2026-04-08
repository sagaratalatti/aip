import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';

const KycParams = Type.Object({
  fingerprint: Type.String({ pattern: '^0x[a-fA-F0-9]{64}$' }),
});

const SubmitKycBody = Type.Object({
  level: Type.Number({ minimum: 0, maximum: 3 }),
  verificationData: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
});

export async function kycRoutes(app: FastifyInstance) {
  // GET /v1/agents/:fingerprint/kyc — Get KYC status
  app.get<{ Params: { fingerprint: string } }>(
    '/:fingerprint/kyc',
    {
      schema: {
        description: "Get an agent's KYC verification status",
        tags: ['agents'],
        params: KycParams,
      },
    },
    async (request) => {
      const { fingerprint } = request.params;
      return app.kycService.getKycStatus(fingerprint);
    },
  );

  // POST /v1/agents/:fingerprint/kyc — Submit KYC verification
  app.post<{
    Params: { fingerprint: string };
    Body: { level: number; verificationData?: Record<string, unknown> };
  }>(
    '/:fingerprint/kyc',
    {
      schema: {
        description: 'Submit KYC verification for an agent',
        tags: ['agents'],
        params: KycParams,
        body: SubmitKycBody,
      },
    },
    async (request) => {
      const { fingerprint } = request.params;
      const { level, verificationData } = request.body;
      return app.kycService.submitVerification(
        fingerprint,
        level as 0 | 1 | 2 | 3,
        verificationData ?? {},
      );
    },
  );
}
