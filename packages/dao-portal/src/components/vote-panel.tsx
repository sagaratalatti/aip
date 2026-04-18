'use client';
import { motion } from 'framer-motion';
import { useAccount, useWriteContract } from 'wagmi';
import { toast } from 'sonner';
import { AIPGovernorABI } from '@aip/shared';
import { Button } from './ui/button';
import { useProposalState, useHasVoted } from '@/lib/hooks/useProposal';

const GOV = process.env.NEXT_PUBLIC_DAO_GOVERNOR_ADDRESS as `0x${string}`;

export function VotePanel({ proposalId }: { proposalId: bigint }) {
  const { address } = useAccount();
  const state = useProposalState(proposalId);
  const voted = useHasVoted(proposalId, address);
  const { writeContractAsync, isPending } = useWriteContract();

  const castVote = async (support: 0 | 1 | 2) => {
    try {
      const hash = await writeContractAsync({
        abi: AIPGovernorABI, address: GOV, functionName: 'castVote', args: [proposalId, support],
      });
      toast.success(`Vote submitted: ${hash.slice(0, 10)}…`);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Vote failed');
    }
  };

  if (!address) return <div className="text-sm text-muted-foreground">Connect wallet to vote</div>;
  if (state.data !== 1) return <div className="text-sm text-muted-foreground">Voting not open</div>;
  if (voted.data) return <div className="text-sm text-green-500">You already voted</div>;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-2">
      <Button disabled={isPending} onClick={() => castVote(1)}>For</Button>
      <Button disabled={isPending} variant="destructive" onClick={() => castVote(0)}>Against</Button>
      <Button disabled={isPending} variant="outline" onClick={() => castVote(2)}>Abstain</Button>
    </motion.div>
  );
}
