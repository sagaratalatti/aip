import { chainFetch, chainFetchMaybe } from './client';

export type Agent = {
  did: string;
  owner: string;
  kycScore: number;
  reputation: number;
  rank: number;
  name?: string;
  status: string;
  registeredAt: string;
};

export type ListAgentsResult = { rows: Agent[]; total: number };

export async function listAgents(opts: { page: number; pageSize: number; query?: string }): Promise<ListAgentsResult> {
  const params = new URLSearchParams({
    page: String(opts.page),
    pageSize: String(opts.pageSize),
  });
  if (opts.query) params.set('q', opts.query);
  return chainFetch<ListAgentsResult>(`/v1/agents/list?${params.toString()}`);
}

export async function getAgentByDid(did: string): Promise<Agent | null> {
  const fingerprint = did.startsWith('did:aip:') ? did.slice(8) : did;
  return chainFetchMaybe<Agent>(`/v1/agents/summary/${encodeURIComponent(fingerprint)}`);
}
