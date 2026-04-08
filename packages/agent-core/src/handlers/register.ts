import { RegisterInputSchema, type RegisterInput } from '../schemas/inputs.js';
import type { ToolHandler } from './types.js';

export interface RegisterOutput {
  fingerprint: string;
  tbaAddress: string;
  tokenId: string;
  ownerDID: string;
}

export const register: ToolHandler<RegisterInput, RegisterOutput> = async (input, ctx) => {
  const start = Date.now();
  const parsed = RegisterInputSchema.parse(input);

  try {
    const agent = await ctx.client.createAgent({
      ownerDID: parsed.ownerDID,
      soulMd: parsed.soulMd,
      identityMd: parsed.identityMd,
      modelConfig: parsed.modelConfig,
      name: parsed.name,
      description: parsed.description,
    });

    return {
      success: true,
      data: {
        fingerprint: agent.fingerprint,
        tbaAddress: agent.tbaAddress,
        tokenId: agent.tokenId.toString(),
        ownerDID: parsed.ownerDID,
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  } catch (err) {
    return {
      success: false,
      error: {
        code: 'REGISTRATION_FAILED',
        message: err instanceof Error ? err.message : 'Failed to register agent',
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  }
};
