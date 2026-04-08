import { getTrustPath, type ToolContext } from '@aip/agent-core';

export function registerTrustPathTool(api: any, ctx: ToolContext): void {
  api.registerTool({
    name: 'aip_get_trust_path',
    description:
      'Find the trust path between two AI agents in the identity graph. Returns whether a path exists, the path nodes, hop count, and trust score.',
    parameters: {
      type: 'object',
      properties: {
        fromFingerprint: {
          type: 'string',
          description: 'Source agent fingerprint',
        },
        toFingerprint: {
          type: 'string',
          description: 'Target agent fingerprint',
        },
      },
      required: ['fromFingerprint', 'toFingerprint'],
    },
    async execute(args: Record<string, unknown>) {
      const result = await getTrustPath(args as any, ctx);
      if (!result.success) {
        throw new Error(result.error?.message ?? 'Failed to compute trust path');
      }
      return result.data;
    },
  });
}
