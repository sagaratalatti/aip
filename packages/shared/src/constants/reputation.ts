export const REPUTATION_WEIGHTS = {
  taskSuccess: 0.30,
  interactionVolume: 0.15,
  trustGraphScore: 0.20,
  ageFactor: 0.10,
  kycLevel: 0.15,
  fraudAbsence: 0.10,
} as const;

export const DECAY_LAMBDA = 0.01;
export const MAX_SCORE = 1000;
export const MIN_SCORE = 0;
export const TRUST_PATH_DECAY_FACTOR = 0.8;
export const MAX_TRUST_PATH_HOPS = 5;
