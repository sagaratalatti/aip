// packages/dao-portal/src/lib/chains.ts
import { defineChain } from 'viem';
import { base, baseSepolia, anvil } from 'viem/chains';

const id = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 31337);
export const activeChain =
  id === base.id ? base :
  id === baseSepolia.id ? baseSepolia :
  anvil;

export const rpcUrl = process.env.NEXT_PUBLIC_RPC_URL ?? 'http://127.0.0.1:8545';
