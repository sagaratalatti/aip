import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { sign, type ToolContext } from '@aip/agent-core';

export function registerSignTool(server: McpServer, ctx: ToolContext) {
  server.tool(
    'aip_sign',
    'MPC-sign a message using the agent\'s Lit Protocol PKP key',
    {
      fingerprint: z.string().describe('Agent fingerprint (0x-prefixed 64-char hex)'),
      message: z.string().describe('Message to sign'),
    },
    async (params) => {
      try {
        const result = await sign(params, ctx);

        if (!result.success || !result.data) {
          return {
            content: [{
              type: 'text' as const,
              text: `**Signing Failed**\n\n${result.error?.message ?? 'Unknown error'}`,
            }],
            isError: true,
          };
        }

        const d = result.data;
        const text = [
          '**Message Signed**',
          '',
          `- **Fingerprint**: \`${d.fingerprint}\``,
          `- **Signature**: \`${d.signature}\``,
          '',
          `> Latency: ${result.metadata?.latencyMs ?? '?'}ms`,
        ].join('\n');

        return { content: [{ type: 'text' as const, text }] };
      } catch (err) {
        return {
          content: [{
            type: 'text' as const,
            text: `**Error**: ${err instanceof Error ? err.message : 'Signing failed'}`,
          }],
          isError: true,
        };
      }
    },
  );
}
