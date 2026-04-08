import { sign, type ToolContext } from '@aip/agent-core';

export function registerSignTool(api: any, ctx: ToolContext): void {
  api.registerTool({
    name: 'aip_sign',
    description:
      'Sign an arbitrary message using an AI agent\'s MPC-managed key. Returns the cryptographic signature.',
    parameters: {
      type: 'object',
      properties: {
        fingerprint: {
          type: 'string',
          description: 'The 0x-prefixed 64-character hex fingerprint of the signing agent',
        },
        message: {
          type: 'string',
          description: 'The message to sign',
        },
      },
      required: ['fingerprint', 'message'],
    },
    async execute(args: Record<string, unknown>) {
      const result = await sign(args as any, ctx);
      if (!result.success) {
        throw new Error(result.error?.message ?? 'Failed to sign message');
      }
      return result.data;
    },
  });
}
