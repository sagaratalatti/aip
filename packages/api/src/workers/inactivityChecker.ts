import type { SupabaseClient } from '@supabase/supabase-js';
import { INACTIVITY_THRESHOLD_DAYS } from '@aip/shared';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('inactivity-checker');

/**
 * Scans for agents inactive beyond INACTIVITY_THRESHOLD_DAYS (90 days)
 * and transitions them from Active (0) to Inactive (1).
 *
 * Designed to run every 6 hours via cron or setInterval.
 */
export class InactivityChecker {
  private intervalHandle: ReturnType<typeof setInterval> | null = null;

  constructor(
    private supabase: SupabaseClient,
    private intervalMs: number = 6 * 60 * 60 * 1000, // 6 hours
  ) {}

  start(): void {
    logger.info('Starting inactivity checker (interval: %dms)', this.intervalMs);
    this.run(); // Run immediately on start
    this.intervalHandle = setInterval(() => this.run(), this.intervalMs);
  }

  stop(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
      logger.info('Inactivity checker stopped');
    }
  }

  async run(): Promise<{ checked: number; deactivated: number }> {
    const cutoff = new Date(
      Date.now() - INACTIVITY_THRESHOLD_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();

    logger.info('Checking for agents inactive since %s', cutoff);

    // Find active agents with no recent interactions
    const { data: staleAgents, error: fetchError } = await this.supabase
      .from('agents')
      .select('fingerprint, updated_at')
      .eq('state', 0) // Active
      .lt('updated_at', cutoff);

    if (fetchError) {
      logger.error('Failed to fetch stale agents: %s', fetchError.message);
      return { checked: 0, deactivated: 0 };
    }

    const agents = staleAgents || [];
    logger.info('Found %d inactive agents to deactivate', agents.length);

    let deactivated = 0;
    for (const agent of agents) {
      // Check if the agent has had any recent interactions
      const { count } = await this.supabase
        .from('interactions')
        .select('id', { count: 'exact', head: true })
        .or(`from_fingerprint.eq.${agent.fingerprint},to_fingerprint.eq.${agent.fingerprint}`)
        .gte('created_at', cutoff);

      if (count && count > 0) {
        // Agent has recent activity — update its timestamp instead
        await this.supabase
          .from('agents')
          .update({ updated_at: new Date().toISOString() })
          .eq('fingerprint', agent.fingerprint);
        continue;
      }

      // Deactivate the agent
      const { error: updateError } = await this.supabase
        .from('agents')
        .update({ state: 1, updated_at: new Date().toISOString() })
        .eq('fingerprint', agent.fingerprint)
        .eq('state', 0); // Optimistic lock: only update if still Active

      if (updateError) {
        logger.error('Failed to deactivate agent %s: %s', agent.fingerprint, updateError.message);
      } else {
        deactivated++;
        logger.info('Deactivated agent %s (last updated: %s)', agent.fingerprint, agent.updated_at);
      }
    }

    logger.info('Inactivity check complete: checked=%d deactivated=%d', agents.length, deactivated);
    return { checked: agents.length, deactivated };
  }
}
