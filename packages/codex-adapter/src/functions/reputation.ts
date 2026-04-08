import type { ChatCompletionTool } from 'openai/resources/chat/completions';

export const aipReputationFunction: ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'aip_reputation',
    description:
      "Get an agent's KYA reputation score (0-1000) with 6-metric breakdown including taskSuccess, trustGraphScore, interactionVolume, kycLevel, ageFactor, fraudAbsence",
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
