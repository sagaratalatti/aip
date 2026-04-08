import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { AIPClient } from '@aip/sdk';
import type { ToolContext } from '@aip/agent-core';
import { loadConfig, type McpServerConfig } from './config.js';
import { registerTools } from './tools/index.js';
import { registerResources } from './resources/index.js';
import { registerPrompts } from './prompts/index.js';

export function createAIPMcpServer(configOverride?: McpServerConfig) {
  const config = configOverride ?? loadConfig();

  const server = new McpServer({
    name: 'aip',
    version: '0.1.0',
  });

  const client = AIPClient.create(config.aip);

  const ctx: ToolContext = {
    client,
    config: config.core,
  };

  registerTools(server, ctx);
  registerResources(server, ctx);
  registerPrompts(server);

  return server;
}
