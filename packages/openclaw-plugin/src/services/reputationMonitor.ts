import { getReputation, type ToolContext } from '@aip/agent-core';

const MONITOR_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes

/**
 * Registers a background service that periodically monitors this agent's
 * own reputation score and warns on decreases or active decay.
 */
export function registerReputationMonitor(api: any, ctx: ToolContext): void {
  const selfFingerprint = ctx.config.selfFingerprint;
  if (!selfFingerprint) {
    return;
  }

  let previousScore: number | null = null;
  let intervalHandle: ReturnType<typeof setInterval> | null = null;

  api.registerService({
    name: 'aip_reputation_monitor',
    description: 'Monitors own agent reputation score for decreases and active decay',

    async start() {
      api.logger.info(
        `Starting reputation monitor for ${selfFingerprint} (interval: 30m)`,
      );

      // Run immediately on start
      await checkReputation();

      intervalHandle = setInterval(checkReputation, MONITOR_INTERVAL_MS);
    },

    async stop() {
      if (intervalHandle) {
        clearInterval(intervalHandle);
        intervalHandle = null;
      }
      api.logger.info('Reputation monitor stopped');
    },
  });

  async function checkReputation(): Promise<void> {
    try {
      const result = await getReputation({ fingerprint: selfFingerprint! }, ctx);

      if (!result.success || !result.data) {
        api.logger.warn('Failed to fetch own reputation — will retry next interval');
        return;
      }

      const { compositeScore, decayActive, tier } = result.data;

      // Warn on score decrease
      if (previousScore !== null && compositeScore < previousScore) {
        api.logger.warn(
          `Reputation decreased: ${previousScore} -> ${compositeScore} (tier: ${tier})`,
        );
      }

      // Warn on active decay
      if (decayActive) {
        api.logger.warn(
          `Reputation decay is active — current score: ${compositeScore} (tier: ${tier}). Consider increasing activity.`,
        );
      }

      previousScore = compositeScore;
    } catch (err) {
      api.logger.error(
        `Reputation monitor error: ${err instanceof Error ? err.message : 'unknown error'}`,
      );
    }
  }
}
