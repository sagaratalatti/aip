import type { SupabaseClient } from '@supabase/supabase-js';
import type { CacheRepository } from '../repositories/CacheRepository.js';
import { REPUTATION_WEIGHTS, DECAY_LAMBDA, MAX_SCORE } from '@aip/shared';

export interface ReputationScore {
  raw: number;
  decayed: number;
  lastUpdated: number;
  metrics: {
    taskSuccess: number;
    interactionVolume: number;
    trustGraphScore: number;
    ageFactor: number;
    kycLevel: number;
    fraudAbsence: number;
  };
}

const REPUTATION_CACHE_TTL = 30; // seconds

export class ReputationService {
  constructor(
    private supabase: SupabaseClient,
    private cache: CacheRepository,
  ) {}

  async getScore(fingerprint: string): Promise<ReputationScore> {
    const cacheKey = `reputation:${fingerprint}`;
    const cached = await this.cache.get<ReputationScore>(cacheKey);
    if (cached) return cached;

    const { data } = await this.supabase
      .from('agent_reputation')
      .select('*')
      .eq('fingerprint', fingerprint)
      .single();

    if (!data) {
      return {
        raw: 0,
        decayed: 0,
        lastUpdated: 0,
        metrics: {
          taskSuccess: 0,
          interactionVolume: 0,
          trustGraphScore: 0,
          ageFactor: 0,
          kycLevel: 0,
          fraudAbsence: 0,
        },
      };
    }

    const metrics = {
      taskSuccess: data.task_success || 0,
      interactionVolume: data.interaction_volume || 0,
      trustGraphScore: data.trust_graph_score || 0,
      ageFactor: data.age_factor || 0,
      kycLevel: data.kyc_level || 0,
      fraudAbsence: data.fraud_absence || 0,
    };

    const raw = this.computeWeightedScore(metrics);
    const lastUpdated = new Date(data.updated_at).getTime() / 1000;
    const daysInactive = (Date.now() / 1000 - lastUpdated) / 86400;
    const decayed = this.applyDecay(raw, daysInactive);

    const score: ReputationScore = { raw, decayed, lastUpdated, metrics };
    await this.cache.set(cacheKey, score, REPUTATION_CACHE_TTL);
    return score;
  }

  async updateMetric(
    fingerprint: string,
    metricId: number,
    value: number,
  ): Promise<ReputationScore> {
    const metricColumns: Record<number, string> = {
      0: 'task_success',
      1: 'interaction_volume',
      2: 'trust_graph_score',
      3: 'age_factor',
      4: 'kyc_level',
      5: 'fraud_absence',
    };

    const column = metricColumns[metricId];
    if (!column) throw new Error(`Invalid metric ID: ${metricId}`);

    const clampedValue = Math.min(Math.max(value, 0), MAX_SCORE);

    await this.supabase
      .from('agent_reputation')
      .upsert({
        fingerprint,
        [column]: clampedValue,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'fingerprint' });

    // Invalidate cache and return fresh score
    await this.cache.delete(`reputation:${fingerprint}`);
    return this.getScore(fingerprint);
  }

  private computeWeightedScore(metrics: ReputationScore['metrics']): number {
    const score =
      metrics.taskSuccess * REPUTATION_WEIGHTS.taskSuccess +
      metrics.interactionVolume * REPUTATION_WEIGHTS.interactionVolume +
      metrics.trustGraphScore * REPUTATION_WEIGHTS.trustGraphScore +
      metrics.ageFactor * REPUTATION_WEIGHTS.ageFactor +
      metrics.kycLevel * REPUTATION_WEIGHTS.kycLevel +
      metrics.fraudAbsence * REPUTATION_WEIGHTS.fraudAbsence;

    return Math.min(Math.round(score), MAX_SCORE);
  }

  private applyDecay(score: number, daysInactive: number): number {
    if (daysInactive <= 0) return score;
    const factor = Math.exp(-DECAY_LAMBDA * daysInactive);
    return Math.round(score * factor);
  }
}
