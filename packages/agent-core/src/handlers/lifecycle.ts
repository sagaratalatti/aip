import { LifecycleInputSchema, type LifecycleInput } from '../schemas/inputs.js';
import { stateLabel } from '../formatters/identity.js';
import type { ToolHandler } from './types.js';

export interface LifecycleOutput {
  fingerprint: string;
  state: string;
  stateCode: number;
}

export const getLifecycle: ToolHandler<LifecycleInput, LifecycleOutput> = async (input, ctx) => {
  const start = Date.now();
  const parsed = LifecycleInputSchema.parse(input);

  try {
    const state = await ctx.client.getState(parsed.fingerprint as `0x${string}`);

    return {
      success: true,
      data: {
        fingerprint: parsed.fingerprint,
        state: stateLabel(state),
        stateCode: state,
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  } catch (err) {
    return {
      success: false,
      error: {
        code: 'LIFECYCLE_FETCH_FAILED',
        message: err instanceof Error ? err.message : 'Failed to fetch lifecycle state',
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  }
};
