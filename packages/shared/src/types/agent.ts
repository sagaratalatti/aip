import type { LifecycleState } from './lifecycle.js';
import type { ReputationScore } from './reputation.js';

export interface AgentIdentity {
  fingerprint: `0x${string}`;
  ownerDID: string;
  tbaAddress: `0x${string}`;
  tokenId: bigint;
  metadataURI: string;
  createdAt: number;
  state: LifecycleState;
  soulHash: `0x${string}`;
  identityHash: `0x${string}`;
  modelConfig: `0x${string}`;
  kycScore?: number;
  kycLevel?: 0 | 1 | 2 | 3;
}

export interface AgentMetadata {
  name: string;
  description: string;
  soulMd: string;
  identityMd: string;
  modelConfig: ModelConfig;
  image?: string;
}

export interface ModelConfig {
  modelName: string;
  modelVersion: string;
  provider: string;
  capabilities: string[];
  parameters?: Record<string, unknown>;
}

export interface CreateAgentInput {
  soulMd: string;
  identityMd: string;
  modelConfig: ModelConfig;
  ownerAddress?: `0x${string}`;
  parentFingerprint?: `0x${string}`;
  deviceId?: string;
  name?: string;
  description?: string;
}

export interface AgentDetails extends AgentIdentity {
  metadata?: AgentMetadata;
  reputation?: ReputationScore;
}
