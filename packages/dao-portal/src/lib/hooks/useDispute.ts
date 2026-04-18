'use client';
import { useReadContract } from 'wagmi';
import { DisputeCouncilABI } from '@aip/shared';
import type { Address } from 'viem';

const COUNCIL = process.env.NEXT_PUBLIC_DAO_COUNCIL_ADDRESS as Address;

export function useIsCouncilMember(addr?: Address) {
  return useReadContract({
    abi: DisputeCouncilABI, address: COUNCIL, functionName: 'isActiveMember',
    args: [addr!], query: { enabled: !!addr },
  });
}
