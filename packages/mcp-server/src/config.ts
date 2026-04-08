import type { AIPConfig } from '@aip/sdk';
import type { AgentCoreConfig } from '@aip/agent-core';

export interface McpServerConfig {
  aip: AIPConfig;
  core: AgentCoreConfig;
}

export function loadConfig(): McpServerConfig {
  const apiKey = process.env.AIP_API_KEY;
  if (!apiKey) {
    throw new Error('AIP_API_KEY environment variable is required');
  }

  const network = (process.env.AIP_NETWORK ?? 'testnet') as 'mainnet' | 'testnet' | 'localhost';
  if (!['mainnet', 'testnet', 'localhost'].includes(network)) {
    throw new Error(`Invalid AIP_NETWORK: ${network}. Must be mainnet, testnet, or localhost`);
  }

  return {
    aip: {
      apiKey,
      apiUrl: process.env.AIP_API_URL,
      network,
    },
    core: {
      selfFingerprint: process.env.AIP_SELF_FINGERPRINT,
      autoVerify: false,
      lowTrustThreshold: 0.3,
    },
  };
}
