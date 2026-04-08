import type { ChatCompletionTool } from 'openai/resources/chat/completions';

export const aipSendTxFunction: ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'aip_send_tx',
    description: "MPC-sign and broadcast a transaction from the agent's token-bound account",
    parameters: {
      type: 'object',
      properties: {
        fingerprint: {
          type: 'string',
          description: 'The 32-byte hex fingerprint of the sending agent',
          pattern: '^0x[a-fA-F0-9]{64}$',
        },
        to: {
          type: 'string',
          description: 'Destination address (0x-prefixed, 20 bytes)',
          pattern: '^0x[a-fA-F0-9]{40}$',
        },
        value: {
          type: 'string',
          description: 'Wei value to send as a decimal string (optional, defaults to 0)',
        },
        data: {
          type: 'string',
          description: 'Hex-encoded calldata for contract interaction (optional)',
        },
      },
      required: ['fingerprint', 'to'],
    },
  },
};
