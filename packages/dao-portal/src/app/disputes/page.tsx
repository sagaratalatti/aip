'use client';
import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { Nav } from '@/components/nav';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { fadeInUp, staggerContainer } from '@/lib/animations';
import { truncateAddress } from '@/lib/utils';
import { daoFetch } from '@/lib/api';

const TYPE_LABEL = ['ReputationFraud', 'Impersonation', 'Malicious', 'Misconduct', 'Other'];
type Dispute = { id: number; subject: string; dispute_type: number; opener: string; resolved_at?: string; is_emergency: boolean };

export default function DisputesPage() {
  const [tab, setTab] = useState<'open' | 'resolved'>('open');
  const { data } = useQuery({
    queryKey: ['dao', 'disputes', tab],
    queryFn: () => daoFetch<{ rows: Dispute[] }>(`/disputes?state=${tab}`),
  });
  return (
    <>
      <Nav />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-3xl font-bold">Disputes</h1>
          <Link href="/disputes/new" className="text-sm underline">Open dispute</Link>
        </div>
        <Tabs value={tab} onValueChange={(v) => setTab(v as 'open' | 'resolved')}>
          <TabsList><TabsTrigger value="open">Open</TabsTrigger><TabsTrigger value="resolved">Resolved</TabsTrigger></TabsList>
        </Tabs>
        <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="mt-6 space-y-3">
          {(data?.rows ?? []).map((d) => (
            <motion.div key={d.id} variants={fadeInUp}>
              <Link href={`/disputes/${d.id}`}>
                <Card className="hover:border-primary">
                  <CardContent className="py-4 flex items-center justify-between">
                    <div>
                      <div className="font-medium">Dispute #{d.id} · <Badge variant="outline">{TYPE_LABEL[d.dispute_type]}</Badge></div>
                      <div className="text-sm text-muted-foreground mt-1">
                        Subject <code>{d.subject.slice(0, 12)}…</code> · opened by {truncateAddress(d.opener)}
                        {d.is_emergency && <Badge className="ml-2" variant="destructive">Emergency</Badge>}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      </main>
    </>
  );
}
