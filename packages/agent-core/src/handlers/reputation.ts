import { ReputationInputSchema, type ReputationInput } from '../schemas/inputs.js';
import { scoreTier, formatMetrics, type ReputationTier } from '../formatters/reputation.js';
import type { ToolHandler } from './types.js';

export interface ReputationOutput {
  fingerprint: string;
  compositeScore: number;
  tier: ReputationTier;
  metrics: Record<string, { score: number; weight: number }>;
  decayActive: boolean;
  lastUpdated: string;
}

export const getReputation: ToolHandler<ReputationInput, ReputationOutput> = async (input, ctx) => {
  const start = Date.now();
  const parsed = ReputationInputSchema.parse(input);

  try {
    const score = await ctx.client.getReputation(parsed.fingerprint as `0x${string}`);

    return {
      success: true,
      data: {
        fingerprint: parsed.fingerprint,
        compositeScore: score.decayed,
        tier: scoreTier(score.decayed),
        metrics: formatMetrics(score.metrics),
        decayActive: score.decayed < score.raw,
        lastUpdated: new Date(score.lastUpdated * 1000).toISOString(),
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  } catch (err) {
    return {
      success: false,
      error: {
        code: 'REPUTATION_FETCH_FAILED',
        message: err instanceof Error ? err.message : 'Failed to fetch reputation',
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  }
};
