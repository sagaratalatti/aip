'use client';

import { useState } from 'react';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { GraphView } from '@/components/graph/GraphView';
import { useGraphConnections, useTrustPath } from '@/hooks/useAgent';
import { useAgentStore } from '@/stores/agentStore';
import { truncateFingerprint, scoreColor } from '@/lib/utils';

export default function GraphPage() {
  const { graphDepth, setGraphDepth } = useAgentStore();
  const [fingerprint, setFingerprint] = useState('');
  const [activeFingerprint, setActiveFingerprint] = useState('');
  const [trustFrom, setTrustFrom] = useState('');
  const [trustTo, setTrustTo] = useState('');
  const [trustActive, setTrustActive] = useState({ from: '', to: '' });

  const { data: graph, isLoading } = useGraphConnections(activeFingerprint, graphDepth);
  const { data: trustPath, isLoading: trustLoading } = useTrustPath(
    trustActive.from,
    trustActive.to,
  );

  const handleExplore = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveFingerprint(fingerprint.trim());
  };

  const handleTrustPath = (e: React.FormEvent) => {
    e.preventDefault();
    setTrustActive({ from: trustFrom.trim(), to: trustTo.trim() });
  };

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold text-white">Trust Graph</h1>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Graph Explorer */}
        <Card>
          <CardHeader>
            <CardTitle>Explore Connections</CardTitle>
          </CardHeader>
          <form onSubmit={handleExplore} className="space-y-4">
            <Input
              placeholder="Agent fingerprint (0x...)"
              value={fingerprint}
              onChange={(e) => setFingerprint(e.target.value)}
            />
            <div className="flex items-center gap-4">
              <label className="text-sm text-gray-400">Depth:</label>
              {[1, 2, 3].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setGraphDepth(d)}
                  className={`rounded px-3 py-1 text-sm ${
                    graphDepth === d
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
            <Button type="submit" variant="secondary">
              Explore
            </Button>
          </form>
        </Card>

        {/* Trust Path */}
        <Card>
          <CardHeader>
            <CardTitle>Compute Trust Path</CardTitle>
          </CardHeader>
          <form onSubmit={handleTrustPath} className="space-y-4">
            <Input
              placeholder="From fingerprint (0x...)"
              value={trustFrom}
              onChange={(e) => setTrustFrom(e.target.value)}
            />
            <Input
              placeholder="To fingerprint (0x...)"
              value={trustTo}
              onChange={(e) => setTrustTo(e.target.value)}
            />
            <Button type="submit" variant="secondary">
              Find Path
            </Button>
          </form>

          {trustLoading && <Spinner className="mt-4" />}
          {trustPath && (
            <div className="mt-4 space-y-2 rounded-lg bg-gray-800/50 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-400">Hops:</span>
                <span className="text-white">{trustPath.hops}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-400">Trust Score:</span>
                <span className={scoreColor(trustPath.score * 1000)}>
                  {(trustPath.score * 100).toFixed(1)}%
                </span>
              </div>
              <div className="mt-2">
                <p className="mb-1 text-xs text-gray-500">Path:</p>
                <div className="flex flex-wrap items-center gap-1">
                  {trustPath.path.map((node, i) => (
                    <span key={i} className="flex items-center gap-1">
                      <code className="rounded bg-gray-800 px-1.5 py-0.5 text-xs text-gray-300">
                        {truncateFingerprint(node)}
                      </code>
                      {i < trustPath.path.length - 1 && (
                        <span className="text-gray-600">&rarr;</span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
          {trustActive.from && trustActive.to && !trustLoading && !trustPath && (
            <p className="mt-4 text-sm text-gray-500">No trust path found between these agents.</p>
          )}
        </Card>
      </div>

      {/* Graph Visualization */}
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <Spinner className="h-8 w-8" />
        </div>
      )}
      {graph && graph.nodes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>
              Graph for {truncateFingerprint(activeFingerprint)} (depth {graphDepth})
            </CardTitle>
          </CardHeader>
          <GraphView data={graph} height={500} />
          <p className="mt-2 text-xs text-gray-600">
            {graph.nodes.length} nodes, {graph.edges.length} edges
          </p>
        </Card>
      )}
    </div>
  );
}
