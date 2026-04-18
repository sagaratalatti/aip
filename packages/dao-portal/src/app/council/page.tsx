'use client';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Nav } from '@/components/nav';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { fadeInUp, staggerContainer } from '@/lib/animations';
import { truncateAddress } from '@/lib/utils';
import { daoFetch } from '@/lib/api';

type Member = { address: string; agent_fingerprint: string; elected_at: string; removed_at?: string; removal_reason?: string };

export default function CouncilPage() {
  const { data, isLoading, error } = useQuery({ queryKey: ['dao', 'council'], queryFn: () => daoFetch<{ rows: Member[] }>('/council/members') });
  return (
    <>
      <Nav />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <h1 className="text-3xl font-bold mb-6">Dispute Council</h1>
        {isLoading && <p className="text-sm text-muted-foreground mb-4">Loading…</p>}
        {error && <p className="text-sm text-destructive mb-4">Failed to load.</p>}
        <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-2">
          {(data?.rows ?? []).map((m) => (
            <motion.div key={m.address} variants={fadeInUp}>
              <Card>
                <CardContent className="py-3 flex items-center justify-between text-sm">
                  <div className="space-y-1">
                    <div className="font-mono">{truncateAddress(m.address)}</div>
                    <div className="text-muted-foreground text-xs">Agent: <code>{m.agent_fingerprint.slice(0, 12)}…</code></div>
                  </div>
                  {m.removed_at
                    ? <Badge variant="outline" aria-label="Removed member">Removed</Badge>
                    : <Badge aria-label="Active member">Active</Badge>}
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </motion.div>
      </main>
    </>
  );
}
