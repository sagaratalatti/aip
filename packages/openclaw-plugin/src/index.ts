import { AIPClient } from '@aip/sdk';
import type { ToolContext } from '@aip/agent-core';
import { type AIPPluginConfig, DEFAULT_CONFIG } from './lib/config.js';
import { registerAllTools } from './tools/index.js';
import { registerAutoVerifyHook } from './hooks/autoVerify.js';
import { registerReputationMonitor } from './services/reputationMonitor.js';
import { registerIdentityContext } from './memory/identityContext.js';
import { registerCliCommands } from './cli/commands.js';

export { type AIPPluginConfig } from './lib/config.js';
export { registerAllTools } from './tools/index.js';
export { registerAutoVerifyHook } from './hooks/autoVerify.js';
export { registerReputationMonitor } from './services/reputationMonitor.js';
export { registerIdentityContext } from './memory/identityContext.js';
export { registerCliCommands } from './cli/commands.js';

/**
 * Plugin entry definition for OpenClaw.
 *
 * Usage with OpenClaw's definePluginEntry:
 * ```typescript
 * import { definePluginEntry } from 'openclaw/plugin-sdk/plugin-entry';
 * import { aipPluginEntry } from '@aip/openclaw-plugin';
 * definePluginEntry(aipPluginEntry);
 * ```
 */
export const aipPluginEntry = {
  id: 'aip',
  name: 'Agent Identity Protocol',
  description: 'Decentralized identity, reputation, and trust for AI agents',
  register(api: any) {
    const rawConfig = api.pluginConfig as Partial<AIPPluginConfig> | undefined;
    const apiUrl = rawConfig?.apiUrl ?? DEFAULT_CONFIG.apiUrl ?? 'http://localhost:3001';
    const apiKey = rawConfig?.apiKey ?? process.env.AIP_API_KEY;

    if (!apiKey) {
      api.logger.error('AIP plugin requires an apiKey in plugin config or AIP_API_KEY env var');
      return;
    }

    const pluginConfig: AIPPluginConfig = {
      apiUrl,
      apiKey,
      chainId: rawConfig?.chainId,
      network: rawConfig?.network ?? DEFAULT_CONFIG.network,
      selfFingerprint: rawConfig?.selfFingerprint,
      autoVerify: rawConfig?.autoVerify ?? DEFAULT_CONFIG.autoVerify,
      lowTrustThreshold: rawConfig?.lowTrustThreshold ?? DEFAULT_CONFIG.lowTrustThreshold,
    };

    const client = AIPClient.create({
      apiKey: pluginConfig.apiKey,
      apiUrl: pluginConfig.apiUrl,
      network: pluginConfig.network,
    });

    const ctx: ToolContext = {
      client,
      config: {
        selfFingerprint: pluginConfig.selfFingerprint,
        autoVerify: pluginConfig.autoVerify,
        lowTrustThreshold: pluginConfig.lowTrustThreshold,
      },
    };

    registerAllTools(api, ctx);

    if (pluginConfig.autoVerify) {
      registerAutoVerifyHook(api, ctx);
      api.logger.info('Auto-verify hook enabled');
    }

    if (pluginConfig.selfFingerprint) {
      registerReputationMonitor(api, ctx);
      registerIdentityContext(api, ctx);
      api.logger.info('Reputation monitor and identity context registered');
    }

    registerCliCommands(api, ctx);

    api.logger.info(
      `AIP plugin loaded — ${pluginConfig.selfFingerprint ? `agent: ${pluginConfig.selfFingerprint}` : 'no self-fingerprint configured'}`,
    );
  },
};
