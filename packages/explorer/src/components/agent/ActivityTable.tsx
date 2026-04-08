'use client';

import { truncateFingerprint, formatTimestamp } from '@/lib/utils';
import { Badge } from '@/components/ui/Badge';
import type { Activity } from '@/lib/api';

interface ActivityTableProps {
  activities: Activity[];
  currentFingerprint: string;
}

export function ActivityTable({ activities, currentFingerprint }: ActivityTableProps) {
  if (activities.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-gray-500">No activity recorded yet.</p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-800 text-left text-gray-500">
            <th className="pb-2 pr-4">Type</th>
            <th className="pb-2 pr-4">Counterparty</th>
            <th className="pb-2">Timestamp</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-800/50">
          {activities.map((a) => {
            const isOutgoing = a.fromFingerprint === currentFingerprint;
            const counterparty = isOutgoing ? a.toFingerprint : a.fromFingerprint;
            return (
              <tr key={a.id} className="text-gray-300">
                <td className="py-2 pr-4">
                  <Badge variant={isOutgoing ? 'default' : 'muted'}>{a.type}</Badge>
                </td>
                <td className="py-2 pr-4">
                  <code className="text-xs">{truncateFingerprint(counterparty)}</code>
                </td>
                <td className="py-2 text-xs text-gray-500">{formatTimestamp(a.timestamp)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
