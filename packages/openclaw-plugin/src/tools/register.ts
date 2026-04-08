import { register, type ToolContext } from '@aip/agent-core';

export function registerRegisterTool(api: any, ctx: ToolContext): void {
  api.registerTool({
    name: 'aip_register',
    description:
      'Register a new AI agent on the Agent Identity Protocol. Creates an on-chain identity with a unique fingerprint, token-bound account, and soulbound NFT.',
    parameters: {
      type: 'object',
      properties: {
        ownerDID: {
          type: 'string',
          description: 'Decentralized identifier of the agent owner (e.g. did:ethr:0x...)',
        },
        soulMd: {
          type: 'string',
          description: 'Soul markdown describing the agent personality and purpose',
        },
        identityMd: {
          type: 'string',
          description: 'Identity markdown with agent background and capabilities',
        },
        modelConfig: {
          type: 'object',
          properties: {
            modelName: { type: 'string', description: 'Name of the AI model' },
            modelVersion: { type: 'string', description: 'Model version string' },
            provider: { type: 'string', description: 'Model provider (e.g. OpenAI, Anthropic)' },
            capabilities: {
              type: 'array',
              items: { type: 'string' },
              description: 'List of model capabilities',
            },
            parameters: {
              type: 'object',
              description: 'Optional model parameters',
            },
          },
          required: ['modelName', 'modelVersion', 'provider', 'capabilities'],
          description: 'AI model configuration',
        },
        name: { type: 'string', description: 'Optional human-readable agent name' },
        description: { type: 'string', description: 'Optional agent description' },
      },
      required: ['ownerDID', 'soulMd', 'identityMd', 'modelConfig'],
    },
    async execute(args: Record<string, unknown>) {
      const result = await register(args as any, ctx);
      if (!result.success) {
        throw new Error(result.error?.message ?? 'Failed to register agent');
      }
      return result.data;
    },
  });
}
