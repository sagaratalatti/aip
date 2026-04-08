'use client';

import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ReputationGauge } from './ReputationGauge';
import { truncateFingerprint, truncateAddress, stateLabel, formatTimestamp } from '@/lib/utils';
import type { Agent } from '@/lib/api';

const stateVariant: Record<number, 'success' | 'warning' | 'danger' | 'muted'> = {
  0: 'success',
  1: 'warning',
  2: 'danger',
  3: 'muted',
};

interface AgentCardProps {
  agent: Agent;
}

export function AgentCard({ agent }: AgentCardProps) {
  return (
    <Link href={`/agents/${agent.fingerprint}`}>
      <Card className="transition-colors hover:border-gray-700">
        <div className="flex items-start justify-between">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center gap-2">
              <code className="text-sm font-medium text-white">
                {truncateFingerprint(agent.fingerprint)}
              </code>
              <Badge variant={stateVariant[agent.state] || 'muted'}>
                {stateLabel(agent.state)}
              </Badge>
            </div>
            <p className="text-xs text-gray-500">
              Owner: {truncateAddress(agent.ownerDID)}
            </p>
            <p className="mt-1 text-xs text-gray-600">
              Created {formatTimestamp(agent.createdAt)}
            </p>
          </div>
          <ReputationGauge
            score={agent.reputation?.decayed ?? 0}
            size="sm"
          />
        </div>
      </Card>
    </Link>
  );
}
