'use client';

import { cn } from '@/lib/utils';
import { scoreColor } from '@/lib/utils';

interface ReputationGaugeProps {
  score: number;
  maxScore?: number;
  size?: 'sm' | 'md' | 'lg';
}

const sizeConfig = {
  sm: { width: 80, stroke: 6, fontSize: 'text-sm' },
  md: { width: 120, stroke: 8, fontSize: 'text-xl' },
  lg: { width: 160, stroke: 10, fontSize: 'text-3xl' },
};

export function ReputationGauge({ score, maxScore = 1000, size = 'md' }: ReputationGaugeProps) {
  const config = sizeConfig[size];
  const radius = (config.width - config.stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.min(score / maxScore, 1);
  const offset = circumference - progress * circumference;

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={config.width} height={config.width} className="-rotate-90">
        <circle
          cx={config.width / 2}
          cy={config.width / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={config.stroke}
          className="text-gray-800"
        />
        <circle
          cx={config.width / 2}
          cy={config.width / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={config.stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className={cn('transition-all duration-700', scoreColor(score))}
        />
      </svg>
      <span className={cn('absolute font-bold', config.fontSize, scoreColor(score))}>
        {score}
      </span>
    </div>
  );
}
