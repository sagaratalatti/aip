import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getTrustPath, type ToolContext } from '@aip/agent-core';

export function registerTrustPathTool(server: McpServer, ctx: ToolContext) {
  server.tool(
    'aip_trust_path',
    'Compute trust path between two agents using BFS with 0.8 decay per hop',
    {
      fromFingerprint: z.string().describe('Source agent fingerprint'),
      toFingerprint: z.string().describe('Target agent fingerprint'),
    },
    async (params) => {
      try {
        const result = await getTrustPath(params, ctx);

        if (!result.success || !result.data) {
          return {
            content: [{
              type: 'text' as const,
              text: `**Trust Path Computation Failed**\n\n${result.error?.message ?? 'Unknown error'}`,
            }],
            isError: true,
          };
        }

        const d = result.data;

        if (!d.found) {
          const text = [
            '**No Trust Path Found**',
            '',
            `No path exists between \`${params.fromFingerprint}\` and \`${params.toFingerprint}\` within 3 hops.`,
          ].join('\n');
          return { content: [{ type: 'text' as const, text }] };
        }

        const pathDisplay = d.path
          .map((fp, i) => `${i + 1}. \`${fp}\``)
          .join('\n');

        const text = [
          '**Trust Path Found**',
          '',
          `- **Hops**: ${d.hops}`,
          `- **Trust Score**: ${d.score} (decay: 0.8 per hop)`,
          '',
          '### Path',
          '',
          pathDisplay,
          '',
          `> Latency: ${result.metadata?.latencyMs ?? '?'}ms`,
        ].join('\n');

        return { content: [{ type: 'text' as const, text }] };
      } catch (err) {
        return {
          content: [{
            type: 'text' as const,
            text: `**Error**: ${err instanceof Error ? err.message : 'Trust path computation failed'}`,
          }],
          isError: true,
        };
      }
    },
  );
}
