import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { register, type ToolContext } from '@aip/agent-core';

export function registerRegisterTool(server: McpServer, ctx: ToolContext) {
  server.tool(
    'aip_register',
    'Create a new on-chain AI agent identity with soulbound NFT, deterministic fingerprint, and token-bound wallet',
    {
      ownerDID: z.string().describe('DID of the agent owner (e.g. did:ethr:0x...)'),
      soulMd: z.string().describe('Soul markdown — the agent\'s core purpose and personality'),
      identityMd: z.string().describe('Identity markdown — the agent\'s public-facing description'),
      modelConfig: z.object({
        modelName: z.string().describe('Model name (e.g. claude-3-opus)'),
        modelVersion: z.string().describe('Model version (e.g. 2024-02-29)'),
        provider: z.string().describe('Model provider (e.g. anthropic)'),
        capabilities: z.array(z.string()).describe('List of agent capabilities'),
        parameters: z.record(z.unknown()).optional().describe('Optional model parameters'),
      }).describe('AI model configuration'),
      name: z.string().optional().describe('Optional display name for the agent'),
      description: z.string().optional().describe('Optional short description'),
    },
    async (params) => {
      try {
        const result = await register(params, ctx);

        if (!result.success || !result.data) {
          return {
            content: [{
              type: 'text' as const,
              text: `**Registration Failed**\n\n${result.error?.message ?? 'Unknown error'}`,
            }],
            isError: true,
          };
        }

        const d = result.data;
        const text = [
          '**Agent Registered Successfully**',
          '',
          '| Field | Value |',
          '|-------|-------|',
          `| Fingerprint | \`${d.fingerprint}\` |`,
          `| Token-Bound Account | \`${d.tbaAddress}\` |`,
          `| Token ID | ${d.tokenId} |`,
          `| Owner DID | \`${d.ownerDID}\` |`,
          '',
          `> Latency: ${result.metadata?.latencyMs ?? '?'}ms`,
        ].join('\n');

        return { content: [{ type: 'text' as const, text }] };
      } catch (err) {
        return {
          content: [{
            type: 'text' as const,
            text: `**Error**: ${err instanceof Error ? err.message : 'Registration failed'}`,
          }],
          isError: true,
        };
      }
    },
  );
}
