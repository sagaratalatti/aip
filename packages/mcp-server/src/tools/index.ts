import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ToolContext } from '@aip/agent-core';
import { registerRegisterTool } from './register.js';
import { registerIdentityTool } from './identity.js';
import { registerReputationTool } from './reputation.js';
import { registerAuthenticateTool } from './authenticate.js';
import { registerTrustPathTool } from './trustPath.js';
import { registerGraphTool } from './graph.js';
import { registerSignTool } from './sign.js';
import { registerSendTxTool } from './sendTx.js';
import { registerLifecycleTool } from './lifecycle.js';
import { registerInteractTool } from './interact.js';

export function registerTools(server: McpServer, ctx: ToolContext) {
  registerRegisterTool(server, ctx);
  registerIdentityTool(server, ctx);
  registerReputationTool(server, ctx);
  registerAuthenticateTool(server, ctx);
  registerTrustPathTool(server, ctx);
  registerGraphTool(server, ctx);
  registerSignTool(server, ctx);
  registerSendTxTool(server, ctx);
  registerLifecycleTool(server, ctx);
  registerInteractTool(server, ctx);
}
