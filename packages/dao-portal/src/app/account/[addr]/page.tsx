'use client';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Nav } from '@/components/nav';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { truncateAddress } from '@/lib/utils';
import { fadeInUp } from '@/lib/animations';
import { daoFetch } from '@/lib/api';

type Account = {
  proposals: Array<{ id: string; description: string }>;
  votes: Array<{ proposal_id: string; support: number; weight: string }>;
  delegation?: { delegate: string };
  councilMember?: { address: string; agent_fingerprint: string };
};

export default function AccountPage() {
  const { addr } = useParams<{ addr: string }>();
  const { data } = useQuery({ queryKey: ['dao', 'account', addr], queryFn: () => daoFetch<Account>(`/accounts/${addr}`) });
  return (
    <>
      <Nav />
      <main className="mx-auto max-w-3xl px-6 py-8 space-y-6">
        <h1 className="text-3xl font-bold font-mono">{truncateAddress(addr)}</h1>
        {data?.councilMember && (
          <motion.div variants={fadeInUp} initial="hidden" animate="visible">
            <Card>
              <CardHeader><CardTitle>Council member</CardTitle></CardHeader>
              <CardContent>Bound agent: <code>{data.councilMember.agent_fingerprint.slice(0, 14)}…</code></CardContent>
            </Card>
          </motion.div>
        )}
        <Card>
          <CardHeader><CardTitle>Proposals ({data?.proposals.length ?? 0})</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            {(data?.proposals ?? []).map((p) => (
              <a key={p.id} href={`/proposals/${p.id}`} className="block hover:text-primary truncate">{p.description.split('\n')[0]}</a>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Votes ({data?.votes.length ?? 0})</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            {(data?.votes ?? []).map((v) => (
              <div key={v.proposal_id}>
                <a href={`/proposals/${v.proposal_id}`} className="hover:text-primary">Proposal #{v.proposal_id.slice(-8)}</a> — {['Against','For','Abstain'][v.support]}
              </div>
            ))}
          </CardContent>
        </Card>
      </main>
    </>
  );
}
