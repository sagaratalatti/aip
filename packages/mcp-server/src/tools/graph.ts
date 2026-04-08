import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getGraph, type ToolContext } from '@aip/agent-core';

export function registerGraphTool(server: McpServer, ctx: ToolContext) {
  server.tool(
    'aip_graph',
    'Get trust graph connections for an agent at a given depth (1-3)',
    {
      fingerprint: z.string().describe('Agent fingerprint (0x-prefixed 64-char hex)'),
      depth: z.number().min(1).max(3).default(1).describe('Graph traversal depth (1-3, default 1)'),
    },
    async (params) => {
      try {
        const result = await getGraph(params, ctx);

        if (!result.success || !result.data) {
          return {
            content: [{
              type: 'text' as const,
              text: `**Graph Fetch Failed**\n\n${result.error?.message ?? 'Unknown error'}`,
            }],
            isError: true,
          };
        }

        const d = result.data;
        const nodesTable = d.nodes.length > 0
          ? d.nodes.map((n) => `| \`${n.id}\` | ${n.type} | ${n.reputationScore ?? 'N/A'} |`).join('\n')
          : '| _(no nodes)_ | | |';

        const edgesTable = d.edges.length > 0
          ? d.edges.map((e) => `| \`${e.from}\` | \`${e.to}\` | ${e.type} | ${e.weight} |`).join('\n')
          : '| _(no edges)_ | | | |';

        const text = [
          `**Trust Graph for \`${d.centerNode}\`**`,
          '',
          `- **Depth**: ${d.depth}`,
          `- **Nodes**: ${d.nodeCount}`,
          `- **Edges**: ${d.edgeCount}`,
          '',
          '### Nodes',
          '',
          '| ID | Type | Reputation |',
          '|----|------|------------|',
          nodesTable,
          '',
          '### Edges',
          '',
          '| From | To | Type | Weight |',
          '|------|----|------|--------|',
          edgesTable,
          '',
          `> Latency: ${result.metadata?.latencyMs ?? '?'}ms`,
        ].join('\n');

        return { content: [{ type: 'text' as const, text }] };
      } catch (err) {
        return {
          content: [{
            type: 'text' as const,
            text: `**Error**: ${err instanceof Error ? err.message : 'Graph fetch failed'}`,
          }],
          isError: true,
        };
      }
    },
  );
}
