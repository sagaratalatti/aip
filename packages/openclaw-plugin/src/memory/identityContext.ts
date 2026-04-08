import { getIdentity, getReputation, type ToolContext } from '@aip/agent-core';

/**
 * Registers a memory prompt supplement that injects the agent's own identity
 * and reputation context into the LLM's memory/system prompt.
 */
export function registerIdentityContext(api: any, ctx: ToolContext): void {
  const selfFingerprint = ctx.config.selfFingerprint;
  if (!selfFingerprint) {
    return;
  }

  api.registerMemoryPromptSupplement(async () => {
    try {
      const [identityResult, reputationResult] = await Promise.all([
        getIdentity({ fingerprint: selfFingerprint }, ctx),
        getReputation({ fingerprint: selfFingerprint }, ctx),
      ]);

      const identity = identityResult.success ? identityResult.data : null;
      const reputation = reputationResult.success ? reputationResult.data : null;

      if (!identity) {
        return {
          label: 'AIP Agent Identity',
          content: `This agent has fingerprint ${selfFingerprint} but identity could not be resolved.`,
        };
      }

      const lines: string[] = [
        `You are an AI agent registered on the Agent Identity Protocol (AIP).`,
        `Fingerprint: ${identity.fingerprint}`,
        `DID: ${identity.ownerDID}`,
        `State: ${identity.state}`,
      ];

      if (identity.metadata?.name) {
        lines.push(`Name: ${identity.metadata.name}`);
      }

      if (reputation) {
        lines.push(
          `Reputation: ${reputation.compositeScore}/1000 (${reputation.tier})`,
        );
        if (reputation.decayActive) {
          lines.push(`Note: Reputation decay is active. Increase activity to maintain score.`);
        }
      }

      lines.push(
        `When identifying yourself to other agents or services, use your fingerprint: ${selfFingerprint}`,
      );

      return {
        label: 'AIP Agent Identity',
        content: lines.join('\n'),
      };
    } catch {
      return {
        label: 'AIP Agent Identity',
        content: `This agent has fingerprint ${selfFingerprint} but identity context could not be loaded.`,
      };
    }
  });
}
