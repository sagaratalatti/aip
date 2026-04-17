import { chainFetch } from './client';

export type ProtocolStats = {
  totalAgents: number;
  kyc: { approved: number; rejected: number; pending: number };
  endorsements: number;
  feesCollectedWei: string;
};

type RawStats = {
  totalAgents: number;
  kycApproved: number;
  kycRejected: number;
  kycPending: number;
  endorsements: number;
  feesCollectedWei: string;
};

export async function getProtocolStats(): Promise<ProtocolStats> {
  const raw = await chainFetch<RawStats>('/v1/agents/stats');
  return {
    totalAgents: raw.totalAgents,
    kyc: { approved: raw.kycApproved, rejected: raw.kycRejected, pending: raw.kycPending },
    endorsements: raw.endorsements,
    feesCollectedWei: raw.feesCollectedWei,
  };
}
