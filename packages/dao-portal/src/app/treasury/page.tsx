'use client';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { formatEther } from 'viem';
import { Nav } from '@/components/nav';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fadeInUp } from '@/lib/animations';
import { daoFetch } from '@/lib/api';

type Treasury = { feeCollectorBalance: string; totalSupply: string; feeCollectorAddress?: string; tokenAddress?: string };

const safeFormat = (s: string | undefined) => {
  if (!s) return '—';
  try { return formatEther(BigInt(s)); } catch { return '—'; }
};

export default function TreasuryPage() {
  const { data, isLoading, error } = useQuery({ queryKey: ['dao', 'treasury'], queryFn: () => daoFetch<Treasury>('/treasury') });
  return (
    <>
      <Nav />
      <main className="mx-auto max-w-3xl px-6 py-8 space-y-6">
        <h1 className="text-3xl font-bold">Treasury</h1>
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {error && <p className="text-sm text-destructive">Failed to load.</p>}
        <motion.div variants={fadeInUp} initial="hidden" animate="visible" aria-live="polite" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle className="text-sm text-muted-foreground">FeeCollector balance</CardTitle></CardHeader>
            <CardContent aria-busy={isLoading}><div className="text-2xl font-semibold">{safeFormat(data?.feeCollectorBalance)} ETH</div></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-sm text-muted-foreground">AIP total supply</CardTitle></CardHeader>
            <CardContent aria-busy={isLoading}><div className="text-2xl font-semibold">{safeFormat(data?.totalSupply)} AIP</div></CardContent>
          </Card>
        </motion.div>
      </main>
    </>
  );
}
