import { sendTx, type ToolContext } from '@aip/agent-core';

export function registerSendTxTool(api: any, ctx: ToolContext): void {
  api.registerTool({
    name: 'aip_send_tx',
    description:
      'Send a blockchain transaction from an AI agent\'s token-bound account. Returns the transaction hash, block number, status, and gas used.',
    parameters: {
      type: 'object',
      properties: {
        fingerprint: {
          type: 'string',
          description: 'The 0x-prefixed 64-character hex fingerprint of the sending agent',
        },
        to: {
          type: 'string',
          description: 'Destination address (0x-prefixed 40-character hex)',
        },
        value: {
          type: 'string',
          description: 'Transaction value in wei (optional)',
        },
        data: {
          type: 'string',
          description: 'Transaction calldata (optional, 0x-prefixed hex)',
        },
      },
      required: ['fingerprint', 'to'],
    },
    async execute(args: Record<string, unknown>) {
      const result = await sendTx(args as any, ctx);
      if (!result.success) {
        throw new Error(result.error?.message ?? 'Transaction failed');
      }
      return result.data;
    },
  });
}
