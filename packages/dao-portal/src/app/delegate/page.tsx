'use client';
import { useEffect, useState } from 'react';
import { useAccount, useReadContract, useWaitForTransactionReceipt, useWriteContract } from 'wagmi';
import { motion } from 'framer-motion';
import { formatEther } from 'viem';
import { toast } from 'sonner';
import { AIPTokenABI } from '@aip/shared';
import { Nav } from '@/components/nav';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { truncateAddress } from '@/lib/utils';
import { fadeInUp } from '@/lib/animations';
import { TOKEN_ADDRESS } from '@/lib/env';

const TOKEN = TOKEN_ADDRESS as `0x${string}`;

export default function DelegatePage() {
  const { address } = useAccount();
  const [target, setTarget] = useState('');
  const [pendingHash, setPendingHash] = useState<`0x${string}` | undefined>();
  const balance = useReadContract({ abi: AIPTokenABI, address: TOKEN, functionName: 'balanceOf', args: [address!], query: { enabled: !!address } });
  const currentDelegate = useReadContract({ abi: AIPTokenABI, address: TOKEN, functionName: 'delegates', args: [address!], query: { enabled: !!address } });
  const votes = useReadContract({ abi: AIPTokenABI, address: TOKEN, functionName: 'getVotes', args: [address!], query: { enabled: !!address } });
  const { writeContractAsync, isPending } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash: pendingHash });

  useEffect(() => {
    if (receipt.isSuccess && pendingHash) {
      toast.success('Delegation confirmed');
      balance.refetch();
      currentDelegate.refetch();
      votes.refetch();
      setPendingHash(undefined);
    }
  }, [receipt.isSuccess, pendingHash, balance, currentDelegate, votes]);

  const delegateTo = async (to: `0x${string}`) => {
    try {
      const hash = await writeContractAsync({ abi: AIPTokenABI, address: TOKEN, functionName: 'delegate', args: [to] });
      setPendingHash(hash);
      toast.success(`Delegation submitted: ${hash.slice(0, 10)}…`);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Delegate failed'); }
  };

  if (!address) return <><Nav /><main className="mx-auto max-w-2xl px-6 py-8">Connect wallet to delegate</main></>;

  const cd = currentDelegate.data as string | undefined;
  const isZero = cd === '0x0000000000000000000000000000000000000000';

  return (
    <>
      <Nav />
      <main className="mx-auto max-w-2xl px-6 py-8 space-y-6">
        <h1 className="text-3xl font-bold">Delegate</h1>
        {(balance.error || votes.error || currentDelegate.error) && (
          <p className="text-sm text-destructive">Failed to load delegation info.</p>
        )}
        <motion.div variants={fadeInUp} initial="hidden" animate="visible" className="grid grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle className="text-sm text-muted-foreground">Balance</CardTitle></CardHeader>
            <CardContent><div className="text-2xl font-semibold">{balance.data ? formatEther(balance.data as bigint) : '—'} AIP</div></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-sm text-muted-foreground">Voting power</CardTitle></CardHeader>
            <CardContent><div className="text-2xl font-semibold">{votes.data ? formatEther(votes.data as bigint) : '—'}</div></CardContent>
          </Card>
        </motion.div>
        <Card>
          <CardHeader><CardTitle>Current delegate</CardTitle></CardHeader>
          <CardContent>
            <div className="font-mono mb-4">{!cd || isZero ? 'none' : truncateAddress(cd)}</div>
            <div className="flex gap-2">
              <Button disabled={isPending} onClick={() => delegateTo(address)}>Self-delegate</Button>
              <Input aria-label="Delegate address" placeholder="0x… address" value={target} onChange={(e) => setTarget(e.target.value)} />
              <Button disabled={isPending || !/^0x[a-fA-F0-9]{40}$/.test(target)} onClick={() => delegateTo(target as `0x${string}`)}>Delegate</Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
