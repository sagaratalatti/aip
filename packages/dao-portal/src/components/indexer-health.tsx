// packages/dao-portal/src/components/indexer-health.tsx
'use client';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { daoFetch } from '@/lib/api';

type Health = { chainHeadBlock: number; lastIndexedBlock: number; lagBlocks: number };

export function IndexerHealth() {
  const { data, error } = useQuery({
    queryKey: ['dao', 'health'],
    queryFn: () => daoFetch<Health>('/health'),
    refetchInterval: 10_000,
  });
  if (error) {
    return (
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        className="fixed bottom-4 right-4 rounded-md border border-border bg-card/80 backdrop-blur px-3 py-1.5 text-xs text-muted-foreground"
      >
        <span className="inline-block w-2 h-2 rounded-full mr-2 bg-muted-foreground/50" />
        indexer offline
      </motion.div>
    );
  }
  if (!data) return null;
  const ok = data.lagBlocks <= 14;
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      className="fixed bottom-4 right-4 rounded-md border border-border bg-card/80 backdrop-blur px-3 py-1.5 text-xs text-muted-foreground"
    >
      <span className={`inline-block w-2 h-2 rounded-full mr-2 ${ok ? 'bg-green-500' : 'bg-amber-500'}`} />
      Block {data.lastIndexedBlock} · {data.lagBlocks} behind
    </motion.div>
  );
}
