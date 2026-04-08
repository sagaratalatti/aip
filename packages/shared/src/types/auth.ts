import type { LifecycleState } from './lifecycle.js';

export interface SIWAChallenge {
  domain: string;
  agentDID: string;
  uri: string;
  version: string;
  chainId: number;
  nonce: string;
  issuedAt: string;
  expirationTime: string;
  capabilities: string[];
  reputationScore: number;
}

export interface SIWAResponse {
  message: string;
  signature: `0x${string}`;
  agentDID: string;
  capabilities: string[];
}

export interface SIWAVerification {
  valid: boolean;
  agentDID: string;
  fingerprint: `0x${string}`;
  capabilities: string[];
  reputationScore: number;
  state: LifecycleState;
}

export interface AuthSession {
  sessionId: string;
  agentDID: string;
  fingerprint: `0x${string}`;
  capabilities: string[];
  address: `0x${string}`;
  createdAt: string;
  expiresAt: string;
}
