import type { ChatCompletionTool } from 'openai/resources/chat/completions';

export const aipTrustPathFunction: ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'aip_trust_path',
    description: 'Compute trust path between two agents with 0.8 decay per hop, max 5 hops',
    parameters: {
      type: 'object',
      properties: {
        fromFingerprint: {
          type: 'string',
          description: 'Fingerprint of the source agent',
          pattern: '^0x[a-fA-F0-9]{64}$',
        },
        toFingerprint: {
          type: 'string',
          description: 'Fingerprint of the target agent',
          pattern: '^0x[a-fA-F0-9]{64}$',
        },
      },
      required: ['fromFingerprint', 'toFingerprint'],
    },
  },
};
