const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

async function fetchAPI<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error?.message || `API error: ${res.status}`);
  }

  return res.json();
}

// ── Types ──

export interface Agent {
  fingerprint: string;
  ownerDID: string;
  tbaAddress: string;
  tokenId: string;
  metadataURI: string;
  createdAt: number;
  state: number;
  soulHash: string;
  identityHash: string;
  modelConfig: string;
  metadata?: Record<string, unknown>;
  reputation?: ReputationScore;
}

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

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  depth: number;
  centerNode: string;
}

export interface GraphNode {
  id: string;
  type: 'agent' | 'human' | 'service';
  fingerprint?: string;
  did?: string;
  reputationScore?: number;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  type: string;
  weight: number;
  timestamp: number;
}

export interface TrustPath {
  path: string[];
  score: number;
  hops: number;
}

export interface Activity {
  id: string;
  fromFingerprint: string;
  toFingerprint: string;
  type: string;
  metadata: Record<string, unknown>;
  timestamp: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  offset: number;
  limit: number;
}

// ── API Functions ──

export async function getAgent(fingerprint: string): Promise<Agent> {
  return fetchAPI<Agent>(`/v1/agents/${fingerprint}`);
}

export async function createAgent(input: {
  soulMd: string;
  identityMd: string;
  modelConfig: {
    modelName: string;
    modelVersion: string;
    provider: string;
    capabilities: string[];
  };
  ownerDID: string;
  name?: string;
  description?: string;
}): Promise<Agent> {
  return fetchAPI<Agent>('/v1/agents', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function getReputation(fingerprint: string): Promise<ReputationScore> {
  return fetchAPI<ReputationScore>(`/v1/agents/${fingerprint}/reputation`);
}

export async function getActivity(
  fingerprint: string,
  offset = 0,
  limit = 20,
): Promise<PaginatedResult<Activity>> {
  return fetchAPI<PaginatedResult<Activity>>(
    `/v1/agents/${fingerprint}/activity?offset=${offset}&limit=${limit}`,
  );
}

export async function getGraphConnections(
  fingerprint: string,
  depth = 1,
): Promise<GraphData> {
  return fetchAPI<GraphData>(`/v1/graph/${fingerprint}/connections?depth=${depth}`);
}

export async function getTrustPath(
  from: string,
  to: string,
): Promise<TrustPath | null> {
  try {
    return await fetchAPI<TrustPath>(`/v1/graph/trust-path?from=${from}&to=${to}`);
  } catch {
    return null;
  }
}
