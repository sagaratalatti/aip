'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';

import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import type { Agent } from '@/lib/chain/agents';

export default function AgentDetailPage() {
  const params = useParams<{ did: string }>();
  // Next 14 App Router leaves dynamic segments URL-encoded in useParams() when
  // the segment contains reserved chars like ':'. Decode before re-encoding for fetch.
  const did = decodeURIComponent(params.did);

  const { data, isLoading, isError } = useQuery<Agent>({
    queryKey: ['agent', did],
    queryFn: async () => {
      const res = await fetch(`/api/admin/agents/${encodeURIComponent(did)}`);
      if (!res.ok) throw new Error('failed');
      return res.json();
    },
  });

  if (isError) {
    return <p className="text-sm text-destructive">Agent not found or unavailable.</p>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {isLoading ? (
            <Skeleton className="h-6 w-64" />
          ) : (
            <div className="flex items-baseline gap-3">
              {data?.name && <span className="text-2xl">{data.name}</span>}
              <span className="font-mono text-sm text-muted-foreground">{data?.did}</span>
            </div>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <span className="text-muted-foreground">Owner:</span>{' '}
          <span className="font-mono">{isLoading ? '…' : data?.owner}</span>
        </div>
        <div>
          <span className="text-muted-foreground">KYC Score:</span>{' '}
          {isLoading ? '…' : data?.kycScore}
        </div>
        <div>
          <span className="text-muted-foreground">Reputation:</span>{' '}
          {isLoading ? '…' : data?.reputation}
        </div>
        <div>
          <span className="text-muted-foreground">Rank:</span>{' '}
          <span className="font-semibold">{isLoading ? '…' : data?.rank}</span>
        </div>
        <div>
          <span className="text-muted-foreground">Status:</span>{' '}
          {isLoading ? '…' : data && <Badge>{data.status}</Badge>}
        </div>
        <div>
          <span className="text-muted-foreground">Registered:</span>{' '}
          {isLoading ? '…' : data && new Date(data.registeredAt).toLocaleString()}
        </div>
      </CardContent>
    </Card>
  );
}
