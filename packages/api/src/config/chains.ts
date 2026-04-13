import { createPublicClient, createWalletClient, http, type Chain } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { arbitrum, arbitrumSepolia, baseSepolia, foundry } from 'viem/chains';

const CHAIN_MAP: Record<number, Chain> = {
  42161: arbitrum,
  421614: arbitrumSepolia,
  84532: baseSepolia,
  31337: foundry,
};

export function getChain(chainId: number): Chain {
  const chain = CHAIN_MAP[chainId];
  if (!chain) throw new Error(`Unsupported chain ID: ${chainId}`);
  return chain;
}

export function createClients(chainId: number, rpcUrl: string, privateKey?: string) {
  const chain = getChain(chainId);
  const transport = http(rpcUrl);

  const publicClient = createPublicClient({ chain, transport });

  const walletClient = privateKey
    ? createWalletClient({
        chain,
        transport,
        account: privateKeyToAccount(
          (privateKey.startsWith('0x') ? privateKey : `0x${privateKey}`) as `0x${string}`,
        ),
      })
    : undefined;

  return { publicClient, walletClient };
}
