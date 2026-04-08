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

export function registerAllTools(api: any, ctx: ToolContext): void {
  registerRegisterTool(api, ctx);
  registerIdentityTool(api, ctx);
  registerReputationTool(api, ctx);
  registerAuthenticateTool(api, ctx);
  registerTrustPathTool(api, ctx);
  registerGraphTool(api, ctx);
  registerSignTool(api, ctx);
  registerSendTxTool(api, ctx);
  registerLifecycleTool(api, ctx);
  registerInteractTool(api, ctx);
}
