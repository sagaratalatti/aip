import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { interact, type ToolContext } from '@aip/agent-core';

export function registerInteractTool(server: McpServer, ctx: ToolContext) {
  server.tool(
    'aip_interact',
    'Log an agent-to-agent interaction to build the trust graph',
    {
      fromFingerprint: z.string().describe('Source agent fingerprint'),
      toFingerprint: z.string().describe('Target agent fingerprint'),
      type: z.string().describe('Interaction type (e.g. "delegation", "collaboration", "verification")'),
      metadata: z.record(z.unknown()).optional().describe('Optional interaction metadata'),
    },
    async (params) => {
      try {
        const result = await interact(params, ctx);

        if (!result.success || !result.data) {
          return {
            content: [{
              type: 'text' as const,
              text: `**Interaction Logging Failed**\n\n${result.error?.message ?? 'Unknown error'}`,
            }],
            isError: true,
          };
        }

        const d = result.data;
        const text = [
          '**Interaction Logged**',
          '',
          '| Field | Value |',
          '|-------|-------|',
          `| From | \`${d.fromFingerprint}\` |`,
          `| To | \`${d.toFingerprint}\` |`,
          `| Type | ${d.type} |`,
          `| Timestamp | ${d.timestamp} |`,
          '',
          `> Latency: ${result.metadata?.latencyMs ?? '?'}ms`,
        ].join('\n');

        return { content: [{ type: 'text' as const, text }] };
      } catch (err) {
        return {
          content: [{
            type: 'text' as const,
            text: `**Error**: ${err instanceof Error ? err.message : 'Interaction logging failed'}`,
          }],
          isError: true,
        };
      }
    },
  );
}
