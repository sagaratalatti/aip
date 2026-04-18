// packages/dao-portal/src/components/proposal-state-badge.tsx
'use client';
import { motion } from 'framer-motion';
import { Badge } from './ui/badge';
import { pulse } from '@/lib/animations';

const STATE_LABELS: Record<number, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  0: { label: 'Pending', variant: 'secondary' },
  1: { label: 'Active', variant: 'default' },
  2: { label: 'Canceled', variant: 'outline' },
  3: { label: 'Defeated', variant: 'destructive' },
  4: { label: 'Succeeded', variant: 'default' },
  5: { label: 'Queued', variant: 'secondary' },
  6: { label: 'Expired', variant: 'outline' },
  7: { label: 'Executed', variant: 'default' },
};

export function ProposalStateBadge({ state }: { state?: number | null }) {
  const entry = state != null ? STATE_LABELS[state] : { label: 'Unknown', variant: 'outline' as const };
  const animate = state === 1 ? 'active' : 'idle';
  return (
    <motion.span variants={pulse} animate={animate} style={{ display: 'inline-block' }}>
      <Badge variant={entry.variant}>{entry.label}</Badge>
    </motion.span>
  );
}
