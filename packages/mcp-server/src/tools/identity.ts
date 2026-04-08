import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getIdentity, type ToolContext } from '@aip/agent-core';

export function registerIdentityTool(server: McpServer, ctx: ToolContext) {
  server.tool(
    'aip_identity',
    'Look up an AI agent\'s on-chain identity by fingerprint, including DID, state, wallet address, and metadata',
    {
      fingerprint: z.string().describe('Agent fingerprint (0x-prefixed 64-char hex)'),
    },
    async (params) => {
      try {
        const result = await getIdentity(params, ctx);

        if (!result.success || !result.data) {
          return {
            content: [{
              type: 'text' as const,
              text: `**Identity Lookup Failed**\n\n${result.error?.message ?? 'Unknown error'}`,
            }],
            isError: true,
          };
        }

        const d = result.data;
        const lines = [
          `**Agent Identity: ${d.metadata?.name ?? 'Unnamed'}**`,
          '',
          '| Field | Value |',
          '|-------|-------|',
          `| Fingerprint | \`${d.fingerprint}\` |`,
          `| Owner DID | \`${d.ownerDID}\` |`,
          `| TBA Address | \`${d.tbaAddress}\` |`,
          `| State | ${d.state} (code: ${d.stateCode}) |`,
          `| Created | ${d.createdAt} |`,
          `| Metadata URI | \`${d.metadataURI}\` |`,
        ];

        if (d.metadata?.description) {
          lines.push(`| Description | ${d.metadata.description} |`);
        }
        if (d.reputationScore !== undefined) {
          lines.push(`| Reputation | ${d.reputationScore}/1000 |`);
        }

        lines.push('', `> Latency: ${result.metadata?.latencyMs ?? '?'}ms`);

        return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
      } catch (err) {
        return {
          content: [{
            type: 'text' as const,
            text: `**Error**: ${err instanceof Error ? err.message : 'Identity lookup failed'}`,
          }],
          isError: true,
        };
      }
    },
  );
}
