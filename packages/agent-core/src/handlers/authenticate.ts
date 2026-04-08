import { AuthenticateInputSchema, type AuthenticateInput } from '../schemas/inputs.js';
import type { ToolHandler } from './types.js';

export interface AuthenticateOutput {
  challengeIssued: boolean;
  nonce: string;
  domain: string;
  agentDID: string;
  capabilities: string[];
  expiresAt: string;
  message: string;
}

export const authenticate: ToolHandler<AuthenticateInput, AuthenticateOutput> = async (
  input,
  ctx,
) => {
  const start = Date.now();
  const parsed = AuthenticateInputSchema.parse(input);

  try {
    // Step 1: Get SIWA challenge from the API
    // The authenticate handler issues the challenge; signing must happen externally
    const agent = await ctx.client.getAgent(parsed.fingerprint as `0x${string}`);
    const { challenge, message } = await ctx.client.getChallenge({
      domain: parsed.domain,
      agentDID: agent.ownerDID,
      capabilities: parsed.capabilities,
    });

    return {
      success: true,
      data: {
        challengeIssued: true,
        nonce: challenge.nonce,
        domain: challenge.domain,
        agentDID: challenge.agentDID,
        capabilities: challenge.capabilities,
        expiresAt: challenge.expirationTime,
        message,
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  } catch (err) {
    return {
      success: false,
      error: {
        code: 'AUTH_FAILED',
        message: err instanceof Error ? err.message : 'Authentication failed',
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  }
};
