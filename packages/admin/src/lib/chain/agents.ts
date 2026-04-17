import { chainFetch, chainFetchMaybe } from './client';

export type Agent = {
  did: string;
  owner: string;
  kycScore: number;
  reputation: number;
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
  return chainFetch<ListAgentsResult>(`/v1/agents?${params.toString()}`);
}

export async function getAgentByDid(did: string): Promise<Agent | null> {
  return chainFetchMaybe<Agent>(`/v1/agents/${encodeURIComponent(did)}`);
}
