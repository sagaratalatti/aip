import { SendTxInputSchema, type SendTxInput } from '../schemas/inputs.js';
import type { ToolHandler } from './types.js';

export interface SendTxOutput {
  txHash: string;
  blockNumber: number;
  status: string;
  gasUsed: string;
}

export const sendTx: ToolHandler<SendTxInput, SendTxOutput> = async (input, ctx) => {
  const start = Date.now();
  const parsed = SendTxInputSchema.parse(input);

  try {
    const receipt = await ctx.client.sendTransaction({
      fingerprint: parsed.fingerprint as `0x${string}`,
      to: parsed.to as `0x${string}`,
      value: parsed.value ? BigInt(parsed.value) : undefined,
      data: parsed.data as `0x${string}` | undefined,
    });

    return {
      success: true,
      data: {
        txHash: receipt.hash,
        blockNumber: receipt.blockNumber,
        status: receipt.status,
        gasUsed: receipt.gasUsed.toString(),
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  } catch (err) {
    return {
      success: false,
      error: {
        code: 'TX_FAILED',
        message: err instanceof Error ? err.message : 'Transaction failed',
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  }
};
