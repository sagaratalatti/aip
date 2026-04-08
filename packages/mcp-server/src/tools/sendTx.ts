import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { sendTx, type ToolContext } from '@aip/agent-core';

export function registerSendTxTool(server: McpServer, ctx: ToolContext) {
  server.tool(
    'aip_send_tx',
    'MPC-sign and broadcast a transaction from the agent\'s token-bound account',
    {
      fingerprint: z.string().describe('Agent fingerprint (0x-prefixed 64-char hex)'),
      to: z.string().describe('Destination address (0x-prefixed 40-char hex)'),
      value: z.string().optional().describe('Transaction value in wei (as string)'),
      data: z.string().optional().describe('Transaction calldata (hex-encoded)'),
    },
    async (params) => {
      try {
        const result = await sendTx(params, ctx);

        if (!result.success || !result.data) {
          return {
            content: [{
              type: 'text' as const,
              text: `**Transaction Failed**\n\n${result.error?.message ?? 'Unknown error'}`,
            }],
            isError: true,
          };
        }

        const d = result.data;
        const text = [
          '**Transaction Sent**',
          '',
          '| Field | Value |',
          '|-------|-------|',
          `| TX Hash | \`${d.txHash}\` |`,
          `| Block Number | ${d.blockNumber} |`,
          `| Status | ${d.status} |`,
          `| Gas Used | ${d.gasUsed} |`,
          '',
          `> Latency: ${result.metadata?.latencyMs ?? '?'}ms`,
        ].join('\n');

        return { content: [{ type: 'text' as const, text }] };
      } catch (err) {
        return {
          content: [{
            type: 'text' as const,
            text: `**Error**: ${err instanceof Error ? err.message : 'Transaction failed'}`,
          }],
          isError: true,
        };
      }
    },
  );
}
