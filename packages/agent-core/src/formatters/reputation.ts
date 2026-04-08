import { REPUTATION_WEIGHTS, type ReputationMetrics } from '@aip/shared';

export type ReputationTier = 'highly_trusted' | 'good' | 'moderate' | 'low' | 'unverified';

export function scoreTier(score: number): ReputationTier {
  if (score >= 800) return 'highly_trusted';
  if (score >= 600) return 'good';
  if (score >= 400) return 'moderate';
  if (score >= 200) return 'low';
  return 'unverified';
}

export function formatMetrics(metrics: ReputationMetrics) {
  return {
    taskSuccess:       { score: metrics.taskSuccess,       weight: REPUTATION_WEIGHTS.taskSuccess },
    trustGraphScore:   { score: metrics.trustGraphScore,   weight: REPUTATION_WEIGHTS.trustGraphScore },
    interactionVolume: { score: metrics.interactionVolume, weight: REPUTATION_WEIGHTS.interactionVolume },
    kycLevel:          { score: metrics.kycLevel,          weight: REPUTATION_WEIGHTS.kycLevel },
    ageFactor:         { score: metrics.ageFactor,         weight: REPUTATION_WEIGHTS.ageFactor },
    fraudAbsence:      { score: metrics.fraudAbsence,      weight: REPUTATION_WEIGHTS.fraudAbsence },
  };
}
