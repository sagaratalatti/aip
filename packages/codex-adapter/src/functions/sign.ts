import type { ChatCompletionTool } from 'openai/resources/chat/completions';

export const aipSignFunction: ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'aip_sign',
    description: "MPC-sign a message using the agent's threshold key",
    parameters: {
      type: 'object',
      properties: {
        fingerprint: {
          type: 'string',
          description: 'The 32-byte hex fingerprint of the signing agent',
          pattern: '^0x[a-fA-F0-9]{64}$',
        },
        message: {
          type: 'string',
          description: 'The message to sign (UTF-8 string)',
          minLength: 1,
        },
      },
      required: ['fingerprint', 'message'],
    },
  },
};
