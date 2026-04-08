import type { ChatCompletionTool } from 'openai/resources/chat/completions';

export const aipAuthenticateFunction: ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'aip_authenticate',
    description: 'Initiate SIWA (Sign-In With Agent) authentication challenge',
    parameters: {
      type: 'object',
      properties: {
        fingerprint: {
          type: 'string',
          description: 'The 32-byte hex fingerprint of the agent to authenticate',
          pattern: '^0x[a-fA-F0-9]{64}$',
        },
        domain: {
          type: 'string',
          description: 'The domain requesting authentication (e.g., app.example.com)',
          minLength: 1,
        },
        capabilities: {
          type: 'array',
          description: 'List of capabilities the agent is requesting (e.g., sign, transact, read)',
          items: { type: 'string' },
          minItems: 1,
        },
      },
      required: ['fingerprint', 'domain', 'capabilities'],
    },
  },
};
