'use client';

import { useParams } from 'next/navigation';
import { useAgent, useReputation, useActivity, useGraphConnections } from '@/hooks/useAgent';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { ReputationGauge } from '@/components/agent/ReputationGauge';
import { ReputationBreakdown } from '@/components/agent/ReputationBreakdown';
import { ActivityTable } from '@/components/agent/ActivityTable';
import { GraphView } from '@/components/graph/GraphView';
import {
  truncateFingerprint,
  truncateAddress,
  stateLabel,
  formatTimestamp,
} from '@/lib/utils';
import { Copy, ExternalLink } from 'lucide-react';

const stateVariant: Record<number, 'success' | 'warning' | 'danger' | 'muted'> = {
  0: 'success',
  1: 'warning',
  2: 'danger',
  3: 'muted',
};

export default function AgentProfilePage() {
  const params = useParams();
  const fingerprint = params.fingerprint as string;

  const { data: agent, isLoading, error } = useAgent(fingerprint);
  const { data: reputation } = useReputation(fingerprint);
  const { data: activity } = useActivity(fingerprint);
  const { data: graph } = useGraphConnections(fingerprint, 2);

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  if (error || !agent) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
        <p className="text-lg font-medium text-white">Agent Not Found</p>
        <p className="mt-2 text-sm text-gray-500">
          No agent exists with fingerprint{' '}
          <code className="text-xs">{truncateFingerprint(fingerprint, 10)}</code>
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-white">Agent Profile</h1>
            <Badge variant={stateVariant[agent.state] || 'muted'}>
              {stateLabel(agent.state)}
            </Badge>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <code className="text-sm text-gray-400">{truncateFingerprint(fingerprint, 12)}</code>
            <button
              onClick={() => navigator.clipboard.writeText(fingerprint)}
              className="text-gray-600 hover:text-gray-400"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        {reputation && <ReputationGauge score={reputation.decayed} size="lg" />}
      </div>

      {/* Details Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Identity Card */}
        <Card>
          <CardHeader>
            <CardTitle>Identity</CardTitle>
          </CardHeader>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-gray-500">Owner DID</dt>
              <dd className="font-mono text-gray-300">{truncateAddress(agent.ownerDID, 8)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">TBA Address</dt>
              <dd className="font-mono text-gray-300">{truncateAddress(agent.tbaAddress)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Token ID</dt>
              <dd className="text-gray-300">{agent.tokenId}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Soul Hash</dt>
              <dd className="font-mono text-gray-300">{truncateFingerprint(agent.soulHash)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Identity Hash</dt>
              <dd className="font-mono text-gray-300">{truncateFingerprint(agent.identityHash)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Created</dt>
              <dd className="text-gray-300">{formatTimestamp(agent.createdAt)}</dd>
            </div>
            {agent.metadataURI && (
              <div className="flex justify-between">
                <dt className="text-gray-500">Metadata</dt>
                <dd>
                  <a
                    href={agent.metadataURI.replace('ipfs://', 'https://gateway.pinata.cloud/ipfs/')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"
                  >
                    IPFS <ExternalLink className="h-3 w-3" />
                  </a>
                </dd>
              </div>
            )}
          </dl>
        </Card>

        {/* Reputation Card */}
        <Card>
          <CardHeader>
            <CardTitle>Reputation Breakdown</CardTitle>
          </CardHeader>
          {reputation ? (
            <>
              <div className="mb-4 flex items-center justify-between text-sm">
                <span className="text-gray-400">
                  Raw: <span className="text-white">{reputation.raw}</span>
                </span>
                <span className="text-gray-400">
                  Decayed: <span className="text-white">{reputation.decayed}</span>
                </span>
                <span className="text-gray-400">
                  Updated: <span className="text-white">{formatTimestamp(reputation.lastUpdated)}</span>
                </span>
              </div>
              <ReputationBreakdown reputation={reputation} />
            </>
          ) : (
            <p className="text-sm text-gray-500">No reputation data available.</p>
          )}
        </Card>
      </div>

      {/* Trust Graph */}
      {graph && graph.nodes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Trust Graph (Depth 2)</CardTitle>
          </CardHeader>
          <GraphView data={graph} width={800} height={400} />
        </Card>
      )}

      {/* Activity */}
      <Card>
        <CardHeader>
          <CardTitle>Activity</CardTitle>
        </CardHeader>
        {activity ? (
          <ActivityTable
            activities={activity.items}
            currentFingerprint={fingerprint}
          />
        ) : (
          <p className="text-sm text-gray-500">Loading activity...</p>
        )}
      </Card>
    </div>
  );
}
