import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { authenticate, type ToolContext } from '@aip/agent-core';

export function registerAuthenticateTool(server: McpServer, ctx: ToolContext) {
  server.tool(
    'aip_authenticate',
    'Initiate SIWA (Sign-In With Agent) authentication — generates a challenge for the agent to sign',
    {
      fingerprint: z.string().describe('Agent fingerprint (0x-prefixed 64-char hex)'),
      domain: z.string().describe('Domain requesting authentication (e.g. myapp.example.com)'),
      capabilities: z.array(z.string()).describe('Requested capabilities (e.g. ["read", "write"])'),
    },
    async (params) => {
      try {
        const result = await authenticate(params, ctx);

        if (!result.success || !result.data) {
          return {
            content: [{
              type: 'text' as const,
              text: `**Authentication Failed**\n\n${result.error?.message ?? 'Unknown error'}`,
            }],
            isError: true,
          };
        }

        const d = result.data;
        const text = [
          '**SIWA Challenge Issued**',
          '',
          '| Field | Value |',
          '|-------|-------|',
          `| Domain | ${d.domain} |`,
          `| Agent DID | \`${d.agentDID}\` |`,
          `| Nonce | \`${d.nonce}\` |`,
          `| Capabilities | ${d.capabilities.join(', ')} |`,
          `| Expires At | ${d.expiresAt} |`,
          '',
          '### Message to Sign',
          '',
          '```',
          d.message,
          '```',
          '',
          `> Latency: ${result.metadata?.latencyMs ?? '?'}ms`,
        ].join('\n');

        return { content: [{ type: 'text' as const, text }] };
      } catch (err) {
        return {
          content: [{
            type: 'text' as const,
            text: `**Error**: ${err instanceof Error ? err.message : 'Authentication failed'}`,
          }],
          isError: true,
        };
      }
    },
  );
}
