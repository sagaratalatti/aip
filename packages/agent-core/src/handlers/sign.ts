import { SignInputSchema, type SignInput } from '../schemas/inputs.js';
import type { ToolHandler } from './types.js';

export interface SignOutput {
  signature: string;
  fingerprint: string;
}

export const sign: ToolHandler<SignInput, SignOutput> = async (input, ctx) => {
  const start = Date.now();
  const parsed = SignInputSchema.parse(input);

  try {
    const result = await ctx.client.signMessage(
      parsed.fingerprint as `0x${string}`,
      parsed.message,
    );

    return {
      success: true,
      data: {
        signature: result.signature,
        fingerprint: parsed.fingerprint,
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  } catch (err) {
    return {
      success: false,
      error: {
        code: 'SIGN_FAILED',
        message: err instanceof Error ? err.message : 'Failed to sign message',
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  }
};
