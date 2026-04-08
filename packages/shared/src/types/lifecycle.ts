export enum LifecycleState {
  Active = 0,
  Inactive = 1,
  Suspended = 2,
  Dead = 3,
}

export interface StateTransition {
  from: LifecycleState;
  to: LifecycleState;
  fingerprint: `0x${string}`;
  reason?: string;
  timestamp: number;
  initiator: string;
}
