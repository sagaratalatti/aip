import { createPublicClient, http, type PublicClient, type Chain } from 'viem';
import { arbitrum, arbitrumSepolia, foundry } from 'viem/chains';

export interface ChainTransportConfig {
  chainId: number;
  rpcUrl?: string;
}

const CHAIN_MAP: Record<number, Chain> = {
  42161: arbitrum,
  421614: arbitrumSepolia,
  31337: foundry,
};

export class ChainTransport {
  private client: PublicClient;

  constructor(config: ChainTransportConfig) {
    const chain = CHAIN_MAP[config.chainId];
    if (!chain) throw new Error(`Unsupported chain: ${config.chainId}`);

    this.client = createPublicClient({
      chain,
      transport: http(config.rpcUrl),
    });
  }

  getClient(): PublicClient {
    return this.client;
  }

  async readContract(params: {
    address: `0x${string}`;
    abi: readonly unknown[];
    functionName: string;
    args?: readonly unknown[];
  }) {
    return this.client.readContract(params as any);
  }

  async getBlockNumber(): Promise<bigint> {
    return this.client.getBlockNumber();
  }
}
