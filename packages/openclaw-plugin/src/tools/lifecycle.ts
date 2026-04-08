import { getLifecycle, type ToolContext } from '@aip/agent-core';

export function registerLifecycleTool(api: any, ctx: ToolContext): void {
  api.registerTool({
    name: 'aip_get_lifecycle',
    description:
      'Get the lifecycle state of an AI agent. Returns the current state (Active, Inactive, Suspended, Dead) and state code.',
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
      const result = await getLifecycle(args as any, ctx);
      if (!result.success) {
        throw new Error(result.error?.message ?? 'Failed to fetch lifecycle state');
      }
      return result.data;
    },
  });
}
