import type { ChatCompletionTool } from 'openai/resources/chat/completions';

export const aipRegisterFunction: ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'aip_register',
    description:
      'Create a new on-chain AI agent identity with soulbound NFT, deterministic fingerprint, and token-bound wallet',
    parameters: {
      type: 'object',
      properties: {
        ownerDID: {
          type: 'string',
          description: 'Decentralized identifier of the agent owner (did:ethr:0x... or did:key:z...)',
          pattern: '^did:(ethr:0x[a-fA-F0-9]{40}|key:z[a-zA-Z0-9]+)$',
        },
        soulMd: {
          type: 'string',
          description:
            'Markdown document describing the agent soul — purpose, values, behavioural constraints',
          minLength: 1,
        },
        identityMd: {
          type: 'string',
          description:
            'Markdown document describing the agent identity — name, version, capabilities, known limitations',
          minLength: 1,
        },
        modelConfig: {
          type: 'object',
          description: 'Model configuration for the AI agent',
          properties: {
            modelName: {
              type: 'string',
              description: 'Name of the AI model (e.g., gpt-4o, claude-3-opus)',
              minLength: 1,
            },
            modelVersion: {
              type: 'string',
              description: 'Semantic version of the model (e.g., 2024-01-01)',
              minLength: 1,
            },
            provider: {
              type: 'string',
              description: 'Model provider (e.g., openai, anthropic, meta)',
              minLength: 1,
            },
            capabilities: {
              type: 'array',
              description: 'List of capabilities (e.g., text-generation, code, vision)',
              items: { type: 'string' },
              minItems: 1,
            },
            parameters: {
              type: 'object',
              description: 'Optional model parameters (temperature, top_p, etc.)',
              additionalProperties: true,
            },
          },
          required: ['modelName', 'modelVersion', 'provider', 'capabilities'],
        },
        name: {
          type: 'string',
          description: 'Human-readable name for the agent (optional)',
        },
        description: {
          type: 'string',
          description: 'Short description of the agent purpose (optional)',
        },
      },
      required: ['ownerDID', 'soulMd', 'identityMd', 'modelConfig'],
    },
  },
};
