import { getGraph, type ToolContext } from '@aip/agent-core';

export function registerGraphTool(api: any, ctx: ToolContext): void {
  api.registerTool({
    name: 'aip_get_graph',
    description:
      'Retrieve the trust graph around an AI agent. Returns nodes (agents) and edges (interactions) at the specified depth.',
    parameters: {
      type: 'object',
      properties: {
        fingerprint: {
          type: 'string',
          description: 'The 0x-prefixed 64-character hex fingerprint of the center agent',
        },
        depth: {
          type: 'number',
          description: 'Graph traversal depth (1-3, default 1)',
        },
      },
      required: ['fingerprint'],
    },
    async execute(args: Record<string, unknown>) {
      const result = await getGraph(args as any, ctx);
      if (!result.success) {
        throw new Error(result.error?.message ?? 'Failed to fetch graph');
      }
      return result.data;
    },
  });
}
