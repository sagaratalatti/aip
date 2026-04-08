export interface AIPPluginConfig {
  /** Base URL for the AIP API */
  apiUrl: string;
  /** API key for authentication */
  apiKey: string;
  /** Chain ID to connect to */
  chainId?: number;
  /** Network environment: mainnet, testnet, or localhost */
  network?: 'mainnet' | 'testnet' | 'localhost';
  /** This agent's fingerprint (enables self-identity features) */
  selfFingerprint?: string;
  /** Automatically verify agents before tool calls */
  autoVerify?: boolean;
  /** Reputation score threshold below which to warn */
  lowTrustThreshold?: number;
}

export const DEFAULT_CONFIG: Partial<AIPPluginConfig> = {
  apiUrl: 'http://localhost:3001',
  network: 'testnet',
  autoVerify: false,
  lowTrustThreshold: 300,
};
