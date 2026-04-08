import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getReputation, type ToolContext } from '@aip/agent-core';

export function registerReputationTool(server: McpServer, ctx: ToolContext) {
  server.tool(
    'aip_reputation',
    'Get an agent\'s KYA (Know Your Agent) reputation score (0-1000) with 6-metric breakdown',
    {
      fingerprint: z.string().describe('Agent fingerprint (0x-prefixed 64-char hex)'),
    },
    async (params) => {
      try {
        const result = await getReputation(params, ctx);

        if (!result.success || !result.data) {
          return {
            content: [{
              type: 'text' as const,
              text: `**Reputation Lookup Failed**\n\n${result.error?.message ?? 'Unknown error'}`,
            }],
            isError: true,
          };
        }

        const d = result.data;
        const metricsRows = Object.entries(d.metrics)
          .map(([name, m]) => `| ${name} | ${m.score} | ${(m.weight * 100).toFixed(0)}% |`)
          .join('\n');

        const text = [
          `**Reputation Score: ${d.compositeScore}/1000 (${d.tier})**`,
          '',
          `- **Fingerprint**: \`${d.fingerprint}\``,
          `- **Decay Active**: ${d.decayActive ? 'Yes' : 'No'}`,
          `- **Last Updated**: ${d.lastUpdated}`,
          '',
          '### Metrics Breakdown',
          '',
          '| Metric | Score | Weight |',
          '|--------|-------|--------|',
          metricsRows,
          '',
          `> Latency: ${result.metadata?.latencyMs ?? '?'}ms`,
        ].join('\n');

        return { content: [{ type: 'text' as const, text }] };
      } catch (err) {
        return {
          content: [{
            type: 'text' as const,
            text: `**Error**: ${err instanceof Error ? err.message : 'Reputation lookup failed'}`,
          }],
          isError: true,
        };
      }
    },
  );
}
