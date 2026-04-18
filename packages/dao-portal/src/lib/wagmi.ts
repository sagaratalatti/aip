// packages/dao-portal/src/lib/wagmi.ts
import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { http } from 'viem';
import { activeChain, rpcUrl } from './chains.js';

export const wagmiConfig = getDefaultConfig({
  appName: 'AIP DAO',
  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? 'demo',
  chains: [activeChain],
  transports: { [activeChain.id]: http(rpcUrl) },
  ssr: true,
});
