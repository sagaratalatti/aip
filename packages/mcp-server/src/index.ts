import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createAIPMcpServer } from './server.js';

async function main() {
  const server = createAIPMcpServer();
  const transport = new StdioServerTransport();

  process.stderr.write('[aip-mcp] Starting AIP MCP server v0.1.0\n');

  await server.connect(transport);

  process.stderr.write('[aip-mcp] Server connected via stdio\n');
}

main().catch((err) => {
  process.stderr.write(`[aip-mcp] Fatal: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});

export { createAIPMcpServer } from './server.js';
export type { McpServerConfig } from './config.js';
export { loadConfig } from './config.js';
