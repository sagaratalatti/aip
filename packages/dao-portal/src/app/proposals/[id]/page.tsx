'use client';
import { useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { useQuery } from '@tanstack/react-query';
import { Nav } from '@/components/nav';
import { TallyBar } from '@/components/tally-bar';
import { VotePanel } from '@/components/vote-panel';
import { ProposalStateBadge } from '@/components/proposal-state-badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { useProposalVotes } from '@/lib/hooks/useProposal';
import { fadeInUp } from '@/lib/animations';
import { truncateAddress } from '@/lib/utils';
import { daoFetch } from '@/lib/api';

type Proposal = {
  id: string; proposer: string; description: string; targets: string[];
  valuesWei: string[]; calldatas: string[]; stateCache?: number;
  template: string; templateData?: unknown;
};

export default function ProposalDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading } = useQuery({
    queryKey: ['dao', 'proposal', id],
    queryFn: () => daoFetch<Proposal>(`/proposals/${id}`),
  });
  const votes = useProposalVotes(BigInt(id));
  const [against, forVotes, abstain] = (votes.data ?? [0n, 0n, 0n]) as readonly [bigint, bigint, bigint];

  return (
    <>
      <Nav />
      <main className="mx-auto max-w-5xl px-6 py-8 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8">
        <motion.div variants={fadeInUp} initial="hidden" animate="visible">
          {isLoading ? <Skeleton className="h-64 w-full" /> : data && (
            <>
              <div className="flex items-center gap-3 mb-2">
                <ProposalStateBadge state={data.stateCache} />
                <span className="font-mono text-xs text-muted-foreground">#{data.id.slice(-8)}</span>
              </div>
              <h1 className="text-3xl font-bold mb-1">{data.description.split('\n')[0]}</h1>
              <div className="text-sm text-muted-foreground mb-6">Proposed by {truncateAddress(data.proposer)}</div>
              <Tabs defaultValue="overview">
                <TabsList>
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="actions">Actions</TabsTrigger>
                  <TabsTrigger value="votes">Votes</TabsTrigger>
                </TabsList>
                <TabsContent value="overview" className="prose prose-invert max-w-none pt-4">
                  <ReactMarkdown>{data.description}</ReactMarkdown>
                </TabsContent>
                <TabsContent value="actions" className="pt-4 space-y-3">
                  {data.targets.map((t, i) => (
                    <Card key={i}>
                      <CardContent className="py-3 text-sm">
                        <div><span className="text-muted-foreground">target</span>: <span className="font-mono">{t}</span></div>
                        <div><span className="text-muted-foreground">value</span>: {data.valuesWei[i]}</div>
                        <div className="truncate"><span className="text-muted-foreground">calldata</span>: <span className="font-mono text-xs">{data.calldatas[i]}</span></div>
                      </CardContent>
                    </Card>
                  ))}
                </TabsContent>
                <TabsContent value="votes" className="pt-4">
                  <VotesList proposalId={id} />
                </TabsContent>
              </Tabs>
            </>
          )}
        </motion.div>
        <aside className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Tally</CardTitle></CardHeader>
            <CardContent><TallyBar forVotes={forVotes} against={against} abstain={abstain} /></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Your vote</CardTitle></CardHeader>
            <CardContent><VotePanel proposalId={BigInt(id)} /></CardContent>
          </Card>
        </aside>
      </main>
    </>
  );
}

function VotesList({ proposalId }: { proposalId: string }) {
  const { data } = useQuery({
    queryKey: ['dao', 'proposal', proposalId, 'votes'],
    queryFn: () => daoFetch<{ rows: Array<{ voter: string; support: number; weight: string; reason?: string }> }>(`/proposals/${proposalId}/votes`),
  });
  return (
    <div className="space-y-2">
      {(data?.rows ?? []).map((v) => (
        <div key={v.voter} className="flex items-center justify-between text-sm border border-border rounded px-3 py-2">
          <span className="font-mono">{truncateAddress(v.voter)}</span>
          <span className={v.support === 1 ? 'text-green-500' : v.support === 0 ? 'text-red-500' : 'text-muted-foreground'}>
            {['Against', 'For', 'Abstain'][v.support]}
          </span>
        </div>
      ))}
    </div>
  );
}
