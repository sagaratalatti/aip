'use client';
import { useReadContract } from 'wagmi';
import { AIPGovernorABI } from '@aip/shared';
import type { Address } from 'viem';
import { GOVERNOR_ADDRESS } from '@/lib/env';

const GOV = GOVERNOR_ADDRESS as Address;

export function useProposalState(id: bigint) {
  return useReadContract({ abi: AIPGovernorABI, address: GOV, functionName: 'state', args: [id] });
}
export function useProposalVotes(id: bigint) {
  return useReadContract({ abi: AIPGovernorABI, address: GOV, functionName: 'proposalVotes', args: [id] });
}
export function useHasVoted(id: bigint, voter?: Address) {
  return useReadContract({
    abi: AIPGovernorABI,
    address: GOV,
    functionName: 'hasVoted',
    args: voter ? [id, voter] : undefined,
    query: { enabled: !!voter },
  });
}
