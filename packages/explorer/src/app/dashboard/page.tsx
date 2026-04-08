'use client';

import { useState } from 'react';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { ReputationGauge } from '@/components/agent/ReputationGauge';
import { useAgent, useReputation } from '@/hooks/useAgent';
import { truncateFingerprint, stateLabel, formatTimestamp } from '@/lib/utils';
import Link from 'next/link';

const stateVariant: Record<number, 'success' | 'warning' | 'danger' | 'muted'> = {
  0: 'success',
  1: 'warning',
  2: 'danger',
  3: 'muted',
};

export default function DashboardPage() {
  const [agentFingerprint, setAgentFingerprint] = useState('');
  const [lookupFp, setLookupFp] = useState('');

  const { data: agent, isLoading, error } = useAgent(lookupFp);
  const { data: reputation } = useReputation(lookupFp);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    setLookupFp(agentFingerprint.trim());
  };

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold text-white">Owner Dashboard</h1>

      {/* Agent Lookup */}
      <Card>
        <CardHeader>
          <CardTitle>Agent Lookup</CardTitle>
        </CardHeader>
        <form onSubmit={handleLookup} className="flex gap-2">
          <div className="flex-1">
            <Input
              placeholder="Enter agent fingerprint (0x...)"
              value={agentFingerprint}
              onChange={(e) => setAgentFingerprint(e.target.value)}
            />
          </div>
          <Button type="submit">Lookup</Button>
        </form>
      </Card>

      {isLoading && (
        <div className="flex justify-center py-8">
          <Spinner className="h-8 w-8" />
        </div>
      )}

      {error && (
        <Card className="border-red-500/20">
          <p className="text-sm text-red-400">Agent not found or error fetching data.</p>
        </Card>
      )}

      {agent && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Agent Overview */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Agent Details</CardTitle>
                <Badge variant={stateVariant[agent.state] || 'muted'}>
                  {stateLabel(agent.state)}
                </Badge>
              </div>
            </CardHeader>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-gray-500">Fingerprint</dt>
                <dd className="mt-1">
                  <Link
                    href={`/agents/${agent.fingerprint}`}
                    className="font-mono text-blue-400 hover:text-blue-300"
                  >
                    {truncateFingerprint(agent.fingerprint, 10)}
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="text-gray-500">Owner DID</dt>
                <dd className="mt-1 font-mono text-gray-300">{truncateFingerprint(agent.ownerDID, 10)}</dd>
              </div>
              <div>
                <dt className="text-gray-500">TBA Address</dt>
                <dd className="mt-1 font-mono text-gray-300">{truncateFingerprint(agent.tbaAddress, 6)}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Token ID</dt>
                <dd className="mt-1 text-gray-300">{agent.tokenId}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Created</dt>
                <dd className="mt-1 text-gray-300">{formatTimestamp(agent.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Model Config</dt>
                <dd className="mt-1 font-mono text-gray-300">{truncateFingerprint(agent.modelConfig)}</dd>
              </div>
            </dl>
          </Card>

          {/* Reputation */}
          <Card>
            <CardHeader>
              <CardTitle>Reputation</CardTitle>
            </CardHeader>
            <div className="flex flex-col items-center gap-4">
              <ReputationGauge score={reputation?.decayed ?? 0} size="lg" />
              {reputation && (
                <div className="w-full space-y-1 text-xs text-gray-500">
                  <div className="flex justify-between">
                    <span>Raw Score</span>
                    <span className="text-gray-300">{reputation.raw}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>With Decay</span>
                    <span className="text-gray-300">{reputation.decayed}</span>
                  </div>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
