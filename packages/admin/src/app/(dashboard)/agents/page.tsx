'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';

import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import type { ListAgentsResult } from '@/lib/chain/agents';

const PAGE_SIZE = 25;

export default function AgentsPage() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');

  const { data, isLoading, isError } = useQuery<ListAgentsResult>({
    queryKey: ['agents', page, q],
    queryFn: async () => {
      const url = new URL('/api/admin/agents', window.location.origin);
      url.searchParams.set('page', String(page));
      url.searchParams.set('pageSize', String(PAGE_SIZE));
      if (q) url.searchParams.set('q', q);
      const res = await fetch(url.toString());
      if (!res.ok) throw new Error('failed');
      return res.json();
    },
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Agents</CardTitle>
        <div className="flex gap-2">
          <Input
            placeholder="Search DID or owner…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            className="w-64"
          />
        </div>
      </CardHeader>
      <CardContent>
        {isError && (
          <p className="mb-4 text-sm text-destructive">Agent list is temporarily unavailable.</p>
        )}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>DID</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>KYC</TableHead>
              <TableHead>Reputation</TableHead>
              <TableHead>Rank</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Registered</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading &&
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={8}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))}
            {!isLoading &&
              (data?.rows ?? []).map((a) => (
                <TableRow key={a.did}>
                  <TableCell className="font-medium">{a.name ?? '—'}</TableCell>
                  <TableCell>
                    <Link
                      href={`/agents/${encodeURIComponent(a.did)}`}
                      className="underline"
                    >
                      {a.did.length > 28 ? `${a.did.slice(0, 14)}…${a.did.slice(-6)}` : a.did}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{a.owner}</TableCell>
                  <TableCell>{a.kycScore}</TableCell>
                  <TableCell>{a.reputation}</TableCell>
                  <TableCell className="font-semibold">{a.rank}</TableCell>
                  <TableCell>
                    <Badge variant={a.status === 'active' ? 'default' : 'secondary'}>
                      {a.status}
                    </Badge>
                  </TableCell>
                  <TableCell>{new Date(a.registeredAt).toLocaleDateString()}</TableCell>
                </TableRow>
              ))}
            {!isLoading && (data?.rows ?? []).length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="text-center text-muted-foreground">
                  No agents found
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <div className="flex items-center justify-between pt-4 text-sm">
          <div className="text-muted-foreground">
            Page {page} of {totalPages}
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
