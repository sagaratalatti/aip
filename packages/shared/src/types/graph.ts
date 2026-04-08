import type { LifecycleState } from './lifecycle.js';

export interface GraphNode {
  id: string;
  type: GraphNodeType;
  fingerprint?: `0x${string}`;
  did?: string;
  reputationScore?: number;
  state?: LifecycleState;
}

export enum GraphNodeType {
  Agent = 'agent',
  Human = 'human',
  Service = 'service',
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  type: GraphEdgeType;
  weight: number;
  timestamp: number;
  metadata?: Record<string, unknown>;
}

export enum GraphEdgeType {
  SpawnedBy = 'SPAWNED_BY',
  InteractedWith = 'INTERACTED_WITH',
  OwnedBy = 'OWNED_BY',
  AuthenticatedTo = 'AUTHENTICATED_TO',
  DelegatedTo = 'DELEGATED_TO',
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  depth: number;
  centerNode: string;
}

export interface TrustPath {
  path: string[];
  score: number;
  hops: number;
}
