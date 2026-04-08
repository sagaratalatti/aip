import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function truncateFingerprint(fp: string, chars = 6): string {
  if (!fp) return '';
  return `${fp.slice(0, chars + 2)}...${fp.slice(-chars)}`;
}

export function truncateAddress(addr: string, chars = 4): string {
  if (!addr) return '';
  return `${addr.slice(0, chars + 2)}...${addr.slice(-chars)}`;
}

export function formatTimestamp(ts: number): string {
  if (!ts) return 'N/A';
  const date = new Date(ts * 1000);
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function stateLabel(state: number): string {
  const labels: Record<number, string> = {
    0: 'Active',
    1: 'Inactive',
    2: 'Suspended',
    3: 'Dead',
  };
  return labels[state] ?? 'Unknown';
}

export function stateColor(state: number): string {
  const colors: Record<number, string> = {
    0: 'text-green-500',
    1: 'text-yellow-500',
    2: 'text-red-500',
    3: 'text-gray-500',
  };
  return colors[state] ?? 'text-gray-400';
}

export function stateBgColor(state: number): string {
  const colors: Record<number, string> = {
    0: 'bg-green-500/10 border-green-500/20',
    1: 'bg-yellow-500/10 border-yellow-500/20',
    2: 'bg-red-500/10 border-red-500/20',
    3: 'bg-gray-500/10 border-gray-500/20',
  };
  return colors[state] ?? 'bg-gray-500/10 border-gray-500/20';
}

export function scoreColor(score: number): string {
  if (score >= 800) return 'text-green-400';
  if (score >= 600) return 'text-blue-400';
  if (score >= 400) return 'text-yellow-400';
  if (score >= 200) return 'text-orange-400';
  return 'text-red-400';
}
