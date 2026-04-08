'use client';

import type { ReputationScore } from '@/lib/api';

interface ReputationBreakdownProps {
  reputation: ReputationScore;
}

const metricLabels: Record<string, string> = {
  taskSuccess: 'Task Success',
  interactionVolume: 'Interaction Volume',
  trustGraphScore: 'Trust Graph',
  ageFactor: 'Age Factor',
  kycLevel: 'KYC Level',
  fraudAbsence: 'Fraud Absence',
};

const metricWeights: Record<string, number> = {
  taskSuccess: 0.3,
  interactionVolume: 0.15,
  trustGraphScore: 0.2,
  ageFactor: 0.1,
  kycLevel: 0.15,
  fraudAbsence: 0.1,
};

export function ReputationBreakdown({ reputation }: ReputationBreakdownProps) {
  const metrics = Object.entries(reputation.metrics) as [string, number][];

  return (
    <div className="space-y-3">
      {metrics.map(([key, value]) => (
        <div key={key}>
          <div className="mb-1 flex items-center justify-between text-sm">
            <span className="text-gray-400">{metricLabels[key] || key}</span>
            <span className="text-gray-200">
              {value} <span className="text-gray-500">/ 1000</span>
              <span className="ml-2 text-xs text-gray-600">
                (w: {((metricWeights[key] || 0) * 100).toFixed(0)}%)
              </span>
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-gray-800">
            <div
              className="h-1.5 rounded-full bg-blue-500 transition-all duration-500"
              style={{ width: `${(value / 1000) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
