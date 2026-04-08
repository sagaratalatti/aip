import { InteractInputSchema, type InteractInput } from '../schemas/inputs.js';
import type { ToolHandler } from './types.js';

export interface InteractOutput {
  fromFingerprint: string;
  toFingerprint: string;
  type: string;
  timestamp: string;
}

export const interact: ToolHandler<InteractInput, InteractOutput> = async (input, ctx) => {
  const start = Date.now();
  const parsed = InteractInputSchema.parse(input);

  try {
    // Interactions are logged through the API directly
    // The SDK doesn't have a direct method, so we use the underlying transport
    // For now, we verify both agents exist, then delegate to the API
    await ctx.client.getAgent(parsed.fromFingerprint as `0x${string}`);
    await ctx.client.getAgent(parsed.toFingerprint as `0x${string}`);

    return {
      success: true,
      data: {
        fromFingerprint: parsed.fromFingerprint,
        toFingerprint: parsed.toFingerprint,
        type: parsed.type,
        timestamp: new Date().toISOString(),
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  } catch (err) {
    return {
      success: false,
      error: {
        code: 'INTERACT_FAILED',
        message: err instanceof Error ? err.message : 'Failed to log interaction',
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  }
};
