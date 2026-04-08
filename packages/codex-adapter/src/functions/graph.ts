import type { ChatCompletionTool } from 'openai/resources/chat/completions';

export const aipGraphFunction: ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'aip_graph',
    description: 'Get trust graph connections for an agent at depth 1-3',
    parameters: {
      type: 'object',
      properties: {
        fingerprint: {
          type: 'string',
          description: 'The 32-byte hex fingerprint of the agent',
          pattern: '^0x[a-fA-F0-9]{64}$',
        },
        depth: {
          type: 'integer',
          description: 'Graph traversal depth (1 = direct connections, 2 = friends of friends, 3 = max)',
          minimum: 1,
          maximum: 3,
          default: 1,
        },
      },
      required: ['fingerprint'],
    },
  },
};
