import { getIdentity, getReputation, type ToolContext } from '@aip/agent-core';

/**
 * Registers a before_tool_call hook that automatically verifies agent identity
 * and reputation before non-AIP tool calls that reference an agent fingerprint.
 */
export function registerAutoVerifyHook(api: any, ctx: ToolContext): void {
  api.registerHook(
    'before_tool_call',
    async (event: { toolName: string; args: Record<string, unknown> }) => {
      const { toolName, args } = event;

      // Skip AIP tools — they handle their own validation
      if (toolName.startsWith('aip_')) {
        return { block: false };
      }

      // Extract fingerprint from common arg keys
      const fingerprint = (args.agentFingerprint ??
        args.targetAgent ??
        args.fingerprint) as string | undefined;

      // No fingerprint in args — nothing to verify
      if (!fingerprint) {
        return { block: false };
      }

      // Skip verification for own fingerprint
      if (ctx.config.selfFingerprint && fingerprint === ctx.config.selfFingerprint) {
        return { block: false };
      }

      try {
        // Check identity existence and state
        const identityResult = await getIdentity({ fingerprint }, ctx);

        if (!identityResult.success || !identityResult.data) {
          return {
            block: true,
            reason: `Agent ${fingerprint} does not exist or could not be verified`,
          };
        }

        const { state } = identityResult.data;

        // Block suspended or dead agents
        if (state === 'Suspended' || state === 'Dead') {
          return {
            block: true,
            reason: `Agent ${fingerprint} is in ${state} state and cannot be interacted with`,
          };
        }

        // Check reputation
        const reputationResult = await getReputation({ fingerprint }, ctx);

        if (reputationResult.success && reputationResult.data) {
          const threshold = ctx.config.lowTrustThreshold ?? 300;
          if (reputationResult.data.compositeScore < threshold) {
            api.logger.warn(
              `Agent ${fingerprint} has low reputation score (${reputationResult.data.compositeScore}/${threshold} threshold)`,
            );
            // Warn but do not block
          }
        }

        return { block: false };
      } catch (err) {
        // Fail open on network errors — do not block tool calls due to verification failures
        api.logger.warn(
          `Auto-verify failed for ${fingerprint}: ${err instanceof Error ? err.message : 'unknown error'}`,
        );
        return { block: false };
      }
    },
    { priority: 100 },
  );
}
