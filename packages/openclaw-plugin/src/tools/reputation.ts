import { getReputation, type ToolContext } from '@aip/agent-core';

export function registerReputationTool(api: any, ctx: ToolContext): void {
  api.registerTool({
    name: 'aip_get_reputation',
    description:
      'Get the reputation score and metrics for an AI agent. Returns composite score, tier, breakdown by metric, and decay status.',
    parameters: {
      type: 'object',
      properties: {
        fingerprint: {
          type: 'string',
          description: 'The 0x-prefixed 64-character hex fingerprint of the agent',
        },
      },
      required: ['fingerprint'],
    },
    async execute(args: Record<string, unknown>) {
      const result = await getReputation(args as any, ctx);
      if (!result.success) {
        throw new Error(result.error?.message ?? 'Failed to get reputation');
      }
      return result.data;
    },
  });
}
