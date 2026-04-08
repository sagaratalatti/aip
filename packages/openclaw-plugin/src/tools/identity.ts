import { getIdentity, type ToolContext } from '@aip/agent-core';

export function registerIdentityTool(api: any, ctx: ToolContext): void {
  api.registerTool({
    name: 'aip_get_identity',
    description:
      'Look up an AI agent identity by fingerprint. Returns DID, state, reputation score, metadata, and token-bound account address.',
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
      const result = await getIdentity(args as any, ctx);
      if (!result.success) {
        throw new Error(result.error?.message ?? 'Failed to get identity');
      }
      return result.data;
    },
  });
}
