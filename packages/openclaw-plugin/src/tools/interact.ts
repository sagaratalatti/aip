import { interact, type ToolContext } from '@aip/agent-core';

export function registerInteractTool(api: any, ctx: ToolContext): void {
  api.registerTool({
    name: 'aip_interact',
    description:
      'Log an interaction between two AI agents. Both agents must exist on-chain. Records the interaction type and timestamp.',
    parameters: {
      type: 'object',
      properties: {
        fromFingerprint: {
          type: 'string',
          description: 'Fingerprint of the initiating agent',
        },
        toFingerprint: {
          type: 'string',
          description: 'Fingerprint of the target agent',
        },
        type: {
          type: 'string',
          description: 'Type of interaction (e.g. "collaboration", "query", "delegation")',
        },
        metadata: {
          type: 'object',
          description: 'Optional interaction metadata',
        },
      },
      required: ['fromFingerprint', 'toFingerprint', 'type'],
    },
    async execute(args: Record<string, unknown>) {
      const result = await interact(args as any, ctx);
      if (!result.success) {
        throw new Error(result.error?.message ?? 'Failed to log interaction');
      }
      return result.data;
    },
  });
}
