import type { FastifyInstance } from 'fastify';
import { createPublicClient, http, type Address } from 'viem';
import { AIPTokenABI } from '@aip/shared';

export async function treasuryRoutes(app: FastifyInstance) {
  app.get('/treasury', { schema: { tags: ['dao'] } }, async () => {
    const client = createPublicClient({ transport: http(app.config.RPC_URL) });
    const feeCollector = process.env.FEE_COLLECTOR_ADDRESS as Address | undefined;
    const balance = feeCollector
      ? await client.getBalance({ address: feeCollector })
      : 0n;
    const tokenAddr = app.config.DAO_TOKEN_ADDRESS as Address | undefined;
    const supply = tokenAddr
      ? ((await client.readContract({ abi: AIPTokenABI, address: tokenAddr, functionName: 'totalSupply' })) as bigint)
      : 0n;
    return {
      feeCollectorBalance: balance.toString(),
      totalSupply: supply.toString(),
      feeCollectorAddress: feeCollector ?? null,
      tokenAddress: tokenAddr ?? null,
    };
  });
}
