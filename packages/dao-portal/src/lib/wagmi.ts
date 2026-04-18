// packages/dao-portal/src/lib/wagmi.ts
import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { http } from 'viem';
import { activeChain, rpcUrl } from './chains';

function resolveProjectId(): string {
  const id = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;
  if (id) return id;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID must be set in production');
  }
  console.warn(
    '[dao-portal] NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID is not set — falling back to "demo" (WalletConnect will be broken at runtime)',
  );
  return 'demo';
}

export const wagmiConfig = getDefaultConfig({
  appName: 'AIP DAO',
  projectId: resolveProjectId(),
  chains: [activeChain],
  transports: { [activeChain.id]: http(rpcUrl) },
  ssr: true,
});
