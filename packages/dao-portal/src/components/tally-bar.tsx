'use client';
import { motion } from 'framer-motion';

export function TallyBar({ forVotes, against, abstain }: { forVotes: bigint; against: bigint; abstain: bigint }) {
  const total = forVotes + against + abstain || 1n;
  const pct = (n: bigint) => Number((n * 10000n) / total) / 100;
  return (
    <div className="space-y-2">
      {[
        { label: 'For', color: 'bg-green-600', n: forVotes },
        { label: 'Against', color: 'bg-red-600', n: against },
        { label: 'Abstain', color: 'bg-muted-foreground', n: abstain },
      ].map((row) => (
        <div key={row.label}>
          <div className="flex justify-between text-sm mb-1">
            <span>{row.label}</span>
            <span className="text-muted-foreground">{pct(row.n).toFixed(1)}%</span>
          </div>
          <div
            className="h-2 bg-muted rounded overflow-hidden"
            role="progressbar"
            aria-valuenow={Math.round(pct(row.n))}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${row.label} votes: ${pct(row.n).toFixed(1)}%`}
          >
            <motion.div
              className={`${row.color} h-full`}
              initial={{ width: 0 }}
              animate={{ width: `${pct(row.n)}%` }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
