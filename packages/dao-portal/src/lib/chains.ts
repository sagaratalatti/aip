// packages/dao-portal/src/lib/chains.ts
import { base, baseSepolia, anvil } from 'viem/chains';

const rawChainId = process.env.NEXT_PUBLIC_CHAIN_ID;
const id = Number(rawChainId ?? 31337);

function resolveActiveChain() {
  if (id === base.id) return base;
  if (id === baseSepolia.id) return baseSepolia;
  if (id === 31337) return anvil;
  if (rawChainId !== undefined) {
    throw new Error(`Unsupported NEXT_PUBLIC_CHAIN_ID: ${id}`);
  }
  return anvil;
}

export const activeChain = resolveActiveChain();
export const rpcUrl = process.env.NEXT_PUBLIC_RPC_URL ?? 'http://127.0.0.1:8545';
