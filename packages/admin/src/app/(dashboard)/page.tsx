'use client';

import { useQuery } from '@tanstack/react-query';

import { StatCard } from '@/components/dashboard/stat-card';
import type { ProtocolStats } from '@/lib/chain/stats';

async function fetchStats(): Promise<ProtocolStats> {
  const res = await fetch('/api/admin/stats');
  if (!res.ok) throw new Error(`stats ${res.status}`);
  return res.json();
}

export default function OverviewPage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['stats'],
    queryFn: fetchStats,
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Protocol Overview</h1>
      {isError && (
        <p className="text-sm text-destructive" role="alert">
          Stats are temporarily unavailable.
          {error instanceof Error && error.message ? ` (${error.message})` : ''}
        </p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Agents" value={data?.totalAgents} loading={isLoading} />
        <StatCard title="KYC Approved" value={data?.kyc.approved} loading={isLoading} />
        <StatCard title="Endorsements" value={data?.endorsements} loading={isLoading} />
        <StatCard title="Fees (wei)" value={data?.feesCollectedWei} loading={isLoading} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <StatCard title="KYC Rejected" value={data?.kyc.rejected} loading={isLoading} />
        <StatCard title="KYC Pending" value={data?.kyc.pending} loading={isLoading} />
      </div>
    </div>
  );
}
