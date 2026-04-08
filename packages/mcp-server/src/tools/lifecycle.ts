import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getLifecycle, type ToolContext } from '@aip/agent-core';

export function registerLifecycleTool(server: McpServer, ctx: ToolContext) {
  server.tool(
    'aip_lifecycle',
    'Get an agent\'s current lifecycle state (Active/Inactive/Suspended/Dead)',
    {
      fingerprint: z.string().describe('Agent fingerprint (0x-prefixed 64-char hex)'),
    },
    async (params) => {
      try {
        const result = await getLifecycle(params, ctx);

        if (!result.success || !result.data) {
          return {
            content: [{
              type: 'text' as const,
              text: `**Lifecycle Lookup Failed**\n\n${result.error?.message ?? 'Unknown error'}`,
            }],
            isError: true,
          };
        }

        const d = result.data;

        const stateEmoji: Record<string, string> = {
          Active: 'Active',
          Inactive: 'Inactive',
          Suspended: 'Suspended',
          Dead: 'Dead',
        };

        const text = [
          '**Agent Lifecycle**',
          '',
          `- **Fingerprint**: \`${d.fingerprint}\``,
          `- **State**: ${stateEmoji[d.state] ?? d.state} (code: ${d.stateCode})`,
          '',
          `> Latency: ${result.metadata?.latencyMs ?? '?'}ms`,
        ].join('\n');

        return { content: [{ type: 'text' as const, text }] };
      } catch (err) {
        return {
          content: [{
            type: 'text' as const,
            text: `**Error**: ${err instanceof Error ? err.message : 'Lifecycle lookup failed'}`,
          }],
          isError: true,
        };
      }
    },
  );
}
