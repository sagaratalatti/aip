import type { AIPClient } from '@aip/sdk';

export interface ToolContext {
  client: AIPClient;
  config: AgentCoreConfig;
}

export interface AgentCoreConfig {
  selfFingerprint?: string;
  autoVerify?: boolean;
  lowTrustThreshold?: number;
}

export interface ToolResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
  metadata?: {
    cached: boolean;
    latencyMs: number;
  };
}

export type ToolHandler<TInput, TOutput> = (
  input: TInput,
  ctx: ToolContext,
) => Promise<ToolResult<TOutput>>;
