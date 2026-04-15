import type { FastifyInstance } from 'fastify';
import { KYCVerifyBody, ErrorResponse } from '../../../types/api.js';

export async function kycStakeRoutes(app: FastifyInstance) {
  app.post(
    '/stake',
    {
      schema: {
        description: 'Get staking instructions (stake directly on-chain)',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: {}, 400: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      return reply.status(200).send({
        message: 'Stake directly on-chain via AgentKYC.stake()',
        kycContractAddress: app.kycContractAddress || 'not-configured',
        requiredApproval: '100000000',
        fingerprint,
      });
    },
  );

  app.post(
    '/withdraw/initiate',
    {
      schema: {
        description: 'Start 7-day withdrawal cooldown (agent must be dead)',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: {}, 400: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      return reply.status(200).send({
        message: 'Initiate withdrawal on-chain via AgentKYC.initiateWithdraw()',
        kycContractAddress: app.kycContractAddress || 'not-configured',
        cooldownDays: 7,
        fingerprint,
      });
    },
  );

  app.post(
    '/withdraw/claim',
    {
      schema: {
        description: 'Claim staked USDC after cooldown',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: {}, 400: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      return reply.status(200).send({
        message: 'Claim withdrawal on-chain via AgentKYC.withdraw()',
        kycContractAddress: app.kycContractAddress || 'not-configured',
        fingerprint,
      });
    },
  );
}
