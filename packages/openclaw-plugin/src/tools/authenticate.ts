import { authenticate, type ToolContext } from '@aip/agent-core';

export function registerAuthenticateTool(api: any, ctx: ToolContext): void {
  api.registerTool({
    name: 'aip_authenticate',
    description:
      'Initiate a Sign-In with Agent (SIWA) authentication challenge. Returns a nonce and message to be signed by the agent.',
    parameters: {
      type: 'object',
      properties: {
        fingerprint: {
          type: 'string',
          description: 'The 0x-prefixed 64-character hex fingerprint of the agent',
        },
        domain: {
          type: 'string',
          description: 'Domain requesting authentication (e.g. app.example.com)',
        },
        capabilities: {
          type: 'array',
          items: { type: 'string' },
          description: 'List of capabilities the agent is requesting',
        },
      },
      required: ['fingerprint', 'domain', 'capabilities'],
    },
    async execute(args: Record<string, unknown>) {
      const result = await authenticate(args as any, ctx);
      if (!result.success) {
        throw new Error(result.error?.message ?? 'Authentication failed');
      }
      return result.data;
    },
  });
}
