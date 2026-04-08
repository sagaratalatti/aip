import type { ChatCompletionTool } from 'openai/resources/chat/completions';

export const aipInteractFunction: ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'aip_interact',
    description: 'Log an agent-to-agent interaction to build trust graph',
    parameters: {
      type: 'object',
      properties: {
        fromFingerprint: {
          type: 'string',
          description: 'Fingerprint of the initiating agent',
          pattern: '^0x[a-fA-F0-9]{64}$',
        },
        toFingerprint: {
          type: 'string',
          description: 'Fingerprint of the receiving agent',
          pattern: '^0x[a-fA-F0-9]{64}$',
        },
        type: {
          type: 'string',
          description:
            'Interaction type (e.g., delegation, collaboration, verification, data-exchange)',
          minLength: 1,
        },
        metadata: {
          type: 'object',
          description: 'Optional key-value metadata about the interaction',
          additionalProperties: true,
        },
      },
      required: ['fromFingerprint', 'toFingerprint', 'type'],
    },
  },
};
