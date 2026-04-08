import { AIPClient } from '@aip/sdk';
import type { ToolContext, AgentCoreConfig, ToolResult } from '@aip/agent-core';
import {
  register,
  getIdentity,
  getReputation,
  authenticate,
  getTrustPath,
  getGraph,
  sign,
  sendTx,
  getLifecycle,
  interact,
} from '@aip/agent-core';

export interface AIPFunctionExecutorConfig {
  apiKey: string;
  apiUrl?: string;
  network?: 'mainnet' | 'testnet' | 'localhost';
  agentCoreConfig?: AgentCoreConfig;
}

type HandlerFn = (input: unknown, ctx: ToolContext) => Promise<ToolResult>;

const handlerMap: Record<string, HandlerFn> = {
  aip_register: register as HandlerFn,
  aip_identity: getIdentity as HandlerFn,
  aip_reputation: getReputation as HandlerFn,
  aip_authenticate: authenticate as HandlerFn,
  aip_trust_path: getTrustPath as HandlerFn,
  aip_graph: getGraph as HandlerFn,
  aip_sign: sign as HandlerFn,
  aip_send_tx: sendTx as HandlerFn,
  aip_lifecycle: getLifecycle as HandlerFn,
  aip_interact: interact as HandlerFn,
};

export class AIPFunctionExecutor {
  private ctx: ToolContext;

  constructor(config: AIPFunctionExecutorConfig) {
    const client = AIPClient.create({
      apiKey: config.apiKey,
      apiUrl: config.apiUrl,
      network: config.network ?? 'testnet',
    });

    this.ctx = {
      client,
      config: config.agentCoreConfig ?? {},
    };
  }

  async execute(functionName: string, args: string): Promise<string> {
    const handler = handlerMap[functionName];
    if (!handler) {
      return JSON.stringify({
        success: false,
        error: {
          code: 'UNKNOWN_FUNCTION',
          message: `Unknown function: ${functionName}. Available: ${Object.keys(handlerMap).join(', ')}`,
        },
      });
    }

    const parsed: unknown = JSON.parse(args);
    const result = await handler(parsed, this.ctx);
    return JSON.stringify(result);
  }
}
