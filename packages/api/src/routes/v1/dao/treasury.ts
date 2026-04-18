import type { FastifyInstance } from 'fastify';
import { createPublicClient, http, type Address } from 'viem';
import { AIPTokenABI } from '@aip/shared';

export async function treasuryRoutes(app: FastifyInstance) {
  const client = createPublicClient({ transport: http(app.config.RPC_URL) });

  app.get('/treasury', { schema: { tags: ['dao'] } }, async () => {
    const feeCollector = process.env.FEE_COLLECTOR_ADDRESS as Address | undefined;
    let balance: bigint = 0n;
    if (feeCollector) {
      try {
        balance = await client.getBalance({ address: feeCollector });
      } catch (err) {
        app.log.warn({ err }, '[dao-routes] treasury getBalance failed');
      }
    }
    const tokenAddr = app.config.DAO_TOKEN_ADDRESS as Address | undefined;
    let supply: bigint = 0n;
    if (tokenAddr) {
      try {
        supply = (await client.readContract({
          abi: AIPTokenABI,
          address: tokenAddr,
          functionName: 'totalSupply',
        })) as bigint;
      } catch (err) {
        app.log.warn({ err }, '[dao-routes] treasury totalSupply readContract failed');
      }
    }
    return {
      feeCollectorBalance: balance.toString(),
      totalSupply: supply.toString(),
      feeCollectorAddress: feeCollector ?? null,
      tokenAddress: tokenAddr ?? null,
    };
  });
}
