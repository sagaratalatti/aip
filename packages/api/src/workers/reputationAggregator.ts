import type { SupabaseClient } from '@supabase/supabase-js';
import { REPUTATION_WEIGHTS, MAX_SCORE, DECAY_LAMBDA } from '@aip/shared';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('reputation-aggregator');

/**
 * Hourly batch processor that recomputes composite reputation scores
 * for all agents, applying decay based on inactivity.
 */
export class ReputationAggregator {
  private intervalHandle: ReturnType<typeof setInterval> | null = null;

  constructor(
    private supabase: SupabaseClient,
    private intervalMs: number = 60 * 60 * 1000, // 1 hour
  ) {}

  start(): void {
    logger.info('Starting reputation aggregator (interval: %dms)', this.intervalMs);
    this.intervalHandle = setInterval(() => this.run(), this.intervalMs);
  }

  stop(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
      logger.info('Reputation aggregator stopped');
    }
  }

  async run(): Promise<{ processed: number }> {
    logger.info('Running reputation aggregation batch');

    const { data: rows, error } = await this.supabase
      .from('agent_reputation')
      .select('fingerprint, task_success, interaction_volume, trust_graph_score, age_factor, kyc_level, fraud_absence, updated_at');

    if (error) {
      logger.error('Failed to fetch reputation data: %s', error.message);
      return { processed: 0 };
    }

    const records = rows || [];
    let processed = 0;

    for (const row of records) {
      const raw =
        (row.task_success || 0) * REPUTATION_WEIGHTS.taskSuccess +
        (row.interaction_volume || 0) * REPUTATION_WEIGHTS.interactionVolume +
        (row.trust_graph_score || 0) * REPUTATION_WEIGHTS.trustGraphScore +
        (row.age_factor || 0) * REPUTATION_WEIGHTS.ageFactor +
        (row.kyc_level || 0) * REPUTATION_WEIGHTS.kycLevel +
        (row.fraud_absence || 0) * REPUTATION_WEIGHTS.fraudAbsence;

      const lastUpdated = new Date(row.updated_at).getTime() / 1000;
      const daysInactive = (Date.now() / 1000 - lastUpdated) / 86400;
      const decayFactor = daysInactive > 0 ? Math.exp(-DECAY_LAMBDA * daysInactive) : 1;
      const compositeScore = Math.min(Math.round(raw * decayFactor), MAX_SCORE);

      // Update composite score in reputation table
      await this.supabase
        .from('agent_reputation')
        .update({ composite_score: compositeScore })
        .eq('fingerprint', row.fingerprint);

      // Sync to agents table for fast lookups
      await this.supabase
        .from('agents')
        .update({ reputation_score: compositeScore })
        .eq('fingerprint', row.fingerprint);

      processed++;
    }

    logger.info('Reputation aggregation complete: processed=%d', processed);
    return { processed };
  }
}
