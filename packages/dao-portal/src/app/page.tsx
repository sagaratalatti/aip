// packages/dao-portal/src/app/page.tsx
'use client';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Nav } from '@/components/nav';
import { IndexerHealth } from '@/components/indexer-health';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { fadeInUp, staggerContainer } from '@/lib/animations';
import { daoFetch } from '@/lib/api';

type Stats = { totalProposals: number; openProposals: number; councilSize: number };

export default function Home() {
  const { data, isLoading, isError } = useQuery({ queryKey: ['dao', 'stats'], queryFn: () => daoFetch<Stats>('/stats') });
  const daoDeployed = Boolean(process.env.NEXT_PUBLIC_DAO_GOVERNOR_ADDRESS);
  const stats: Array<{ label: string; key: keyof Stats }> = [
    { label: 'Open proposals', key: 'openProposals' },
    { label: 'Total proposals', key: 'totalProposals' },
    { label: 'Council members', key: 'councilSize' },
  ];
  return (
    <>
      <Nav />
      <main className="mx-auto max-w-5xl px-6 py-10">
        <motion.section variants={staggerContainer} initial="hidden" animate="visible">
          <motion.h1 variants={fadeInUp} className="text-4xl font-bold tracking-tight">AIP governance</motion.h1>
          <motion.p variants={fadeInUp} className="mt-3 text-muted-foreground max-w-xl">
            Vote on proposals, resolve disputes, delegate voting power. All actions are on-chain.
          </motion.p>
          <motion.div variants={fadeInUp} className="mt-6 flex gap-3">
            {daoDeployed ? (
              <>
                <Link href="/proposals"><Button>Browse proposals</Button></Link>
                <Link href="/proposals/new"><Button variant="outline">Create proposal</Button></Link>
              </>
            ) : (
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span><Button disabled>Browse proposals</Button></span>
                  </TooltipTrigger>
                  <TooltipContent>Coming soon</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span><Button variant="outline" disabled>Create proposal</Button></span>
                  </TooltipTrigger>
                  <TooltipContent>Coming soon</TooltipContent>
                </Tooltip>
              </>
            )}
          </motion.div>
        </motion.section>

        <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-4">
          {stats.map((s) => (
            <motion.div key={s.label} variants={fadeInUp}>
              <Card>
                <CardHeader><CardTitle className="text-sm text-muted-foreground">{s.label}</CardTitle></CardHeader>
                <CardContent>
                  {isLoading ? (
                    <Skeleton className="h-20 w-full" />
                  ) : isError ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="text-3xl font-semibold text-muted-foreground cursor-help">—</span>
                      </TooltipTrigger>
                      <TooltipContent>couldn&apos;t load stats</TooltipContent>
                    </Tooltip>
                  ) : (
                    <div className="text-3xl font-semibold">{data?.[s.key] ?? 0}</div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </motion.div>
      </main>
      <IndexerHealth />
    </>
  );
}
