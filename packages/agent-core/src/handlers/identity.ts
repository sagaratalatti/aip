import { IdentityInputSchema, type IdentityInput } from '../schemas/inputs.js';
import { stateLabel } from '../formatters/identity.js';
import type { ToolHandler } from './types.js';

export interface IdentityOutput {
  fingerprint: string;
  ownerDID: string;
  tbaAddress: string;
  state: string;
  stateCode: number;
  createdAt: string;
  metadataURI: string;
  metadata?: {
    name: string;
    description: string;
  };
  reputationScore?: number;
}

export const getIdentity: ToolHandler<IdentityInput, IdentityOutput> = async (input, ctx) => {
  const start = Date.now();
  const parsed = IdentityInputSchema.parse(input);

  try {
    const agent = await ctx.client.getAgent(parsed.fingerprint as `0x${string}`);

    return {
      success: true,
      data: {
        fingerprint: agent.fingerprint,
        ownerDID: agent.ownerDID,
        tbaAddress: agent.tbaAddress,
        state: stateLabel(agent.state),
        stateCode: agent.state,
        createdAt: new Date(agent.createdAt * 1000).toISOString(),
        metadataURI: agent.metadataURI,
        metadata: agent.metadata
          ? { name: agent.metadata.name, description: agent.metadata.description }
          : undefined,
        reputationScore: agent.reputation?.decayed,
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  } catch (err) {
    return {
      success: false,
      error: {
        code: 'AGENT_NOT_FOUND',
        message: err instanceof Error ? err.message : `Agent not found: ${parsed.fingerprint}`,
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  }
};
