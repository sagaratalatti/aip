export interface ReputationScore {
  raw: number;
  decayed: number;
  lastUpdated: number;
  metrics: ReputationMetrics;
}

export interface ReputationMetrics {
  taskSuccess: number;
  interactionVolume: number;
  trustGraphScore: number;
  ageFactor: number;
  kycLevel: number;
  fraudAbsence: number;
}

export interface ReputationUpdate {
  fingerprint: `0x${string}`;
  metricId: ReputationMetricId;
  value: number;
}

export enum ReputationMetricId {
  TaskSuccess = 0,
  InteractionVolume = 1,
  TrustGraphScore = 2,
  AgeFactor = 3,
  KycLevel = 4,
  FraudAbsence = 5,
}
