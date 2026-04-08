import type { ChatCompletionTool } from 'openai/resources/chat/completions';

export const aipIdentityFunction: ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'aip_identity',
    description: "Look up an AI agent's on-chain identity by fingerprint",
    parameters: {
      type: 'object',
      properties: {
        fingerprint: {
          type: 'string',
          description: 'The 32-byte hex fingerprint of the agent (0x-prefixed, 66 chars)',
          pattern: '^0x[a-fA-F0-9]{64}$',
        },
      },
      required: ['fingerprint'],
    },
  },
};
