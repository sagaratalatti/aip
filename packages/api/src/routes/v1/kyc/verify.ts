import type { FastifyInstance } from 'fastify';
import { keccak256, toHex } from 'viem';
import { KYCVerifyBody, KYCVerifyResponse, ErrorResponse } from '../../../types/api.js';

export async function kycVerifyRoutes(app: FastifyInstance) {
  // GET /v1/kyc/:fingerprint
  app.get(
    '/:fingerprint',
    {
      schema: {
        description: 'Get KYC verification data for an agent',
        tags: ['kyc'],
        params: { type: 'object', properties: { fingerprint: { type: 'string' } } },
        response: { 200: {}, 404: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.params as { fingerprint: string };
      const data = await app.onChainKycService.getKYCData(fingerprint as `0x${string}`);
      return reply.status(200).send(data);
    },
  );

  // POST /v1/kyc/verify/email
  app.post(
    '/verify/email',
    {
      schema: {
        description: 'Submit email verification for an agent',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: KYCVerifyResponse, 400: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      const proofHash = keccak256(toHex(`email:${fingerprint}:${Date.now()}`));
      const result = await app.onChainKycService.submitVerification(
        fingerprint as `0x${string}`, 0, proofHash,
      );
      return reply.status(200).send(result);
    },
  );

  // POST /v1/kyc/verify/google
  app.post(
    '/verify/google',
    {
      schema: {
        description: 'Submit Google verification for an agent',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: KYCVerifyResponse, 400: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      const proofHash = keccak256(toHex(`google:${fingerprint}:${Date.now()}`));
      const result = await app.onChainKycService.submitVerification(
        fingerprint as `0x${string}`, 1, proofHash,
      );
      return reply.status(200).send(result);
    },
  );

  // POST /v1/kyc/verify/x
  app.post(
    '/verify/x',
    {
      schema: {
        description: 'Submit X (Twitter) verification for an agent',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: KYCVerifyResponse, 400: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      const proofHash = keccak256(toHex(`x:${fingerprint}:${Date.now()}`));
      const result = await app.onChainKycService.submitVerification(
        fingerprint as `0x${string}`, 2, proofHash,
      );
      return reply.status(200).send(result);
    },
  );

  // POST /v1/kyc/verify/instagram
  app.post(
    '/verify/instagram',
    {
      schema: {
        description: 'Submit Instagram verification for an agent',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: KYCVerifyResponse, 400: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      const proofHash = keccak256(toHex(`instagram:${fingerprint}:${Date.now()}`));
      const result = await app.onChainKycService.submitVerification(
        fingerprint as `0x${string}`, 3, proofHash,
      );
      return reply.status(200).send(result);
    },
  );

  // POST /v1/kyc/verify/coinbase
  app.post(
    '/verify/coinbase',
    {
      schema: {
        description: 'Submit Coinbase verification for an agent',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: KYCVerifyResponse, 400: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      const proofHash = keccak256(toHex(`coinbase:${fingerprint}:${Date.now()}`));
      const result = await app.onChainKycService.submitVerification(
        fingerprint as `0x${string}`, 4, proofHash,
      );
      return reply.status(200).send(result);
    },
  );
}
