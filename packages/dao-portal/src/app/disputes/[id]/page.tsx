'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAccount, useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
import { motion } from 'framer-motion';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { DisputeCouncilABI } from '@aip/shared';
import { Nav } from '@/components/nav';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useIsCouncilMember } from '@/lib/hooks/useDispute';
import { truncateAddress } from '@/lib/utils';
import { fadeInUp } from '@/lib/animations';
import { daoFetch } from '@/lib/api';
import { COUNCIL_ADDRESS } from '@/lib/env';

const COUNCIL = COUNCIL_ADDRESS as `0x${string}`;
const TYPES = ['AgentSuspension', 'MachineBan'];

type DisputeDetail = {
  id: number; subject: string; dispute_type: number; opener: string;
  evidence_uri?: string; is_emergency: boolean; opened_at: string;
  resolved_at?: string; outcome?: number;
  votes: Array<{ voter: string; support: boolean; voted_at: string }>;
};

export default function DisputeDetail() {
  const { id } = useParams<{ id: string }>();
  const { address } = useAccount();
  const member = useIsCouncilMember(address);
  const { writeContractAsync, isPending } = useWriteContract();
  const queryClient = useQueryClient();
  const [pendingHash, setPendingHash] = useState<`0x${string}` | undefined>();
  const receipt = useWaitForTransactionReceipt({ hash: pendingHash });

  const validId = /^\d+$/.test(id ?? '');

  const { data, isLoading, error } = useQuery({
    queryKey: ['dao', 'dispute', id],
    queryFn: () => daoFetch<DisputeDetail>(`/disputes/${id}`),
    enabled: validId,
  });

  useEffect(() => {
    if (receipt.isSuccess && pendingHash) {
      toast.success('Transaction confirmed');
      queryClient.invalidateQueries({ queryKey: ['dao', 'dispute', id] });
      member.refetch();
      setPendingHash(undefined);
    }
  }, [receipt.isSuccess, pendingHash, id, queryClient, member]);

  if (!validId) {
    return (
      <>
        <Nav />
        <main className="mx-auto max-w-3xl px-6 py-8">
          <p className="text-destructive">Invalid dispute ID.</p>
        </main>
      </>
    );
  }

  const vote = async (support: boolean) => {
    try {
      const hash = await writeContractAsync({
        abi: DisputeCouncilABI, address: COUNCIL, functionName: 'vote',
        args: [BigInt(id), support],
      });
      setPendingHash(hash);
      toast.success(`Vote submitted: ${hash.slice(0, 10)}…`);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Vote failed'); }
  };

  const resolve = async () => {
    try {
      const hash = await writeContractAsync({
        abi: DisputeCouncilABI, address: COUNCIL, functionName: 'resolveDispute',
        args: [BigInt(id)],
      });
      setPendingHash(hash);
      toast.success(`Resolve submitted: ${hash.slice(0, 10)}…`);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Resolve failed'); }
  };

  const appeal = async () => {
    try {
      const hash = await writeContractAsync({
        abi: DisputeCouncilABI, address: COUNCIL, functionName: 'appealToGovernor',
        args: [BigInt(id)],
      });
      setPendingHash(hash);
      toast.success(`Appeal submitted: ${hash.slice(0, 10)}…`);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Appeal failed'); }
  };

  return (
    <>
      <Nav />
      <main className="mx-auto max-w-3xl px-6 py-8 space-y-6">
        <motion.div variants={fadeInUp} initial="hidden" animate="visible">
          {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {error && <p className="text-sm text-destructive">Failed to load dispute.</p>}
          {data && (
            <>
              <h1 className="text-3xl font-bold mb-2">Dispute #{data.id}</h1>
              <div className="text-sm text-muted-foreground mb-4">
                Subject <code>{data.subject}</code> · opener {truncateAddress(data.opener)}
                <Badge className="ml-2" variant="outline">{TYPES[data.dispute_type] ?? 'Unknown'}</Badge>
                {data.is_emergency && <Badge className="ml-2" variant="destructive">Emergency</Badge>}
              </div>
              {data.evidence_uri && (
                <Card>
                  <CardHeader><CardTitle>Evidence</CardTitle></CardHeader>
                  <CardContent className="text-sm font-mono">{data.evidence_uri}</CardContent>
                </Card>
              )}
              <Card className="mt-4">
                <CardHeader><CardTitle>Votes ({data.votes.length})</CardTitle></CardHeader>
                <CardContent className="space-y-1 text-sm">
                  {data.votes.map((v) => (
                    <div key={v.voter} className="flex justify-between">
                      <span className="font-mono">{truncateAddress(v.voter)}</span>
                      <span className={v.support ? 'text-green-500' : 'text-red-500'}>{v.support ? 'For' : 'Against'}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
              {member.isSuccess && member.data && !data.resolved_at && (
                <div className="flex gap-2 mt-4">
                  <Button disabled={isPending} onClick={() => vote(true)}>Vote for</Button>
                  <Button disabled={isPending} variant="destructive" onClick={() => vote(false)}>Vote against</Button>
                  <Button disabled={isPending} variant="outline" onClick={resolve}>Resolve</Button>
                </div>
              )}
              {data.resolved_at && data.outcome === 2 && address && address.toLowerCase() === data.opener.toLowerCase() && (
                <Button disabled={isPending} variant="outline" onClick={appeal} className="mt-4">Appeal to Governor</Button>
              )}
            </>
          )}
        </motion.div>
      </main>
    </>
  );
}
