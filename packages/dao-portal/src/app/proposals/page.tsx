// packages/dao-portal/src/app/proposals/page.tsx
'use client';
import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { Nav } from '@/components/nav';
import { IndexerHealth } from '@/components/indexer-health';
import { ProposalStateBadge } from '@/components/proposal-state-badge';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { truncateAddress } from '@/lib/utils';
import { fadeInUp, staggerContainer } from '@/lib/animations';
import { daoFetch } from '@/lib/api';

type Proposal = { id: string; description: string; proposer: string; stateCache: number | null; template: string; blockNumber: number };

export default function ProposalsPage() {
  const [tab, setTab] = useState<string>('all');
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dao', 'proposals', tab],
    queryFn: () => daoFetch<{ rows: Proposal[]; total: number }>(
      `/proposals?page=1&pageSize=50${tab !== 'all' ? `&state=${tab}` : ''}`,
    ),
  });
  return (
    <>
      <Nav />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-3xl font-bold">Proposals</h1>
          <Link href="/proposals/new" className="text-sm underline">Create proposal</Link>
        </div>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="open">Open</TabsTrigger>
            <TabsTrigger value="queued">Queued</TabsTrigger>
            <TabsTrigger value="executed">Executed</TabsTrigger>
            <TabsTrigger value="defeated">Defeated</TabsTrigger>
          </TabsList>
        </Tabs>
        <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="mt-6 space-y-3">
          {isLoading && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}
          {isError && (
            <Card>
              <CardContent className="py-8 text-center">
                <p className="text-muted-foreground mb-4">Couldn&apos;t load proposals</p>
                <Button variant="ghost" onClick={() => refetch()}>Retry</Button>
              </CardContent>
            </Card>
          )}
          {!isLoading && !isError && (data?.rows ?? []).map((p) => (
            <motion.div key={p.id} variants={fadeInUp}>
              <Link href={`/proposals/${p.id}`}>
                <Card className="hover:border-primary transition-colors">
                  <CardContent className="py-4 flex items-center justify-between">
                    <div>
                      <div className="font-medium truncate max-w-[48ch]">{p.description.split('\n')[0] || `Proposal #${p.id.slice(-8)}`}</div>
                      <div className="text-sm text-muted-foreground mt-1">
                        by {truncateAddress(p.proposer)} · template: <span className="font-mono">{p.template}</span>
                      </div>
                    </div>
                    <ProposalStateBadge state={p.stateCache} />
                  </CardContent>
                </Card>
              </Link>
            </motion.div>
          ))}
          {!isLoading && !isError && (data?.rows ?? []).length === 0 && (
            <Card><CardContent className="py-10 text-center text-muted-foreground">No proposals yet</CardContent></Card>
          )}
          {!isLoading && !isError && data && data.total > data.rows.length && (
            <p className="text-sm text-muted-foreground text-center pt-2">
              Showing {data.rows.length} of {data.total}
            </p>
          )}
        </motion.div>
      </main>
      <IndexerHealth />
    </>
  );
}
