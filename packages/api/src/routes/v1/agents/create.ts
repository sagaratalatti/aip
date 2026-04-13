import type { FastifyInstance } from 'fastify';
import { CreateAgentBody, AgentResponse, ErrorResponse } from '../../../types/api.js';

export async function createAgentRoute(app: FastifyInstance) {
  app.post(
    '/',
    {
      schema: {
        description: 'Create a new agent with identity fingerprint',
        tags: ['agents'],
        body: CreateAgentBody,
        response: {
          201: AgentResponse,
          400: ErrorResponse,
          401: ErrorResponse,
          429: ErrorResponse,
        },
      },
    },
    async (request, reply) => {
      const body = request.body as {
        soulMd: string;
        identityMd: string;
        modelConfig: {
          modelName: string;
          modelVersion: string;
          provider: string;
          capabilities: string[];
          parameters?: Record<string, unknown>;
        };
        ownerDID: string;
        ownerAddress?: string;
        parentFingerprint?: string;
        deviceId?: string;
        name?: string;
        description?: string;
      };

      const agent = await app.agentService.createAgent(
        {
          soulMd: body.soulMd,
          identityMd: body.identityMd,
          modelConfig: body.modelConfig,
          ownerAddress: body.ownerAddress as `0x${string}` | undefined,
          parentFingerprint: body.parentFingerprint as `0x${string}` | undefined,
          deviceId: body.deviceId,
          name: body.name,
          description: body.description,
        },
        body.ownerDID,
      );

      return reply.status(201).send({
        ...agent,
        tokenId: agent.tokenId.toString(),
      });
    },
  );
}
