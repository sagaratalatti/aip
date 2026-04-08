import { LifecycleState } from '@aip/shared';

const STATE_LABELS: Record<number, string> = {
  [LifecycleState.Active]: 'Active',
  [LifecycleState.Inactive]: 'Inactive',
  [LifecycleState.Suspended]: 'Suspended',
  [LifecycleState.Dead]: 'Dead',
};

export function stateLabel(state: LifecycleState): string {
  return STATE_LABELS[state] ?? 'Unknown';
}

export function truncateFingerprint(fp: string): string {
  if (fp.length <= 14) return fp;
  return `${fp.slice(0, 8)}...${fp.slice(-4)}`;
}
