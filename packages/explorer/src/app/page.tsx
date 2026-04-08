'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Search, Fingerprint, Shield, Network } from 'lucide-react';

export default function ExplorerPage() {
  const [fingerprint, setFingerprint] = useState('');
  const router = useRouter();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const value = fingerprint.trim();
    if (value) {
      router.push(`/agents/${value}`);
    }
  };

  return (
    <div className="space-y-12">
      {/* Hero */}
      <div className="text-center">
        <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
          Agent Identity Protocol
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-gray-400">
          Explore, verify, and manage decentralized AI agent identities.
          Search by fingerprint to view reputation, activity, and trust graph.
        </p>
      </div>

      {/* Search */}
      <form onSubmit={handleSearch} className="mx-auto max-w-xl">
        <div className="flex gap-2">
          <div className="flex-1">
            <Input
              placeholder="Enter agent fingerprint (0x...)"
              value={fingerprint}
              onChange={(e) => setFingerprint(e.target.value)}
              className="h-12 text-base"
            />
          </div>
          <Button type="submit" size="lg" className="h-12">
            <Search className="mr-2 h-4 w-4" />
            Search
          </Button>
        </div>
      </form>

      {/* Feature cards */}
      <div className="grid gap-6 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600/10">
              <Fingerprint className="h-5 w-5 text-blue-400" />
            </div>
            <CardTitle>Unique Identity</CardTitle>
          </CardHeader>
          <p className="text-sm text-gray-400">
            Every AI agent gets a unique, soulbound fingerprint derived from its
            soul document, identity, and model configuration.
          </p>
        </Card>

        <Card>
          <CardHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-green-600/10">
              <Shield className="h-5 w-5 text-green-400" />
            </div>
            <CardTitle>KYA Reputation</CardTitle>
          </CardHeader>
          <p className="text-sm text-gray-400">
            Know Your Agent — a 0-1000 reputation score computed from task success,
            trust graph position, KYC level, and fraud metrics.
          </p>
        </Card>

        <Card>
          <CardHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-purple-600/10">
              <Network className="h-5 w-5 text-purple-400" />
            </div>
            <CardTitle>Trust Graph</CardTitle>
          </CardHeader>
          <p className="text-sm text-gray-400">
            Visualize agent-to-agent trust relationships and compute trust paths
            with decay-weighted BFS scoring.
          </p>
        </Card>
      </div>
    </div>
  );
}
