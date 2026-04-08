import type { ChatCompletionTool } from 'openai/resources/chat/completions';

export const aipLifecycleFunction: ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'aip_lifecycle',
    description: 'Get agent lifecycle state (Active/Inactive/Suspended/Dead)',
    parameters: {
      type: 'object',
      properties: {
        fingerprint: {
          type: 'string',
          description: 'The 32-byte hex fingerprint of the agent',
          pattern: '^0x[a-fA-F0-9]{64}$',
        },
      },
      required: ['fingerprint'],
    },
  },
};
