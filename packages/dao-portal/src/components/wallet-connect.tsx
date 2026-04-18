// packages/dao-portal/src/components/wallet-connect.tsx
'use client';
import { ConnectButton } from '@rainbow-me/rainbowkit';
export function WalletConnect() { return <ConnectButton accountStatus="avatar" chainStatus="icon" showBalance={false} />; }
