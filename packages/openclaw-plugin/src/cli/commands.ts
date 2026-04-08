import { getIdentity, getReputation, type ToolContext } from '@aip/agent-core';

/**
 * Registers CLI subcommands under the `aip` namespace.
 */
export function registerCliCommands(api: any, ctx: ToolContext): void {
  api.registerCli(
    (registrar: any) => {
      // aip status — health check
      registrar.command('status', 'Check AIP API connectivity and health', async () => {
        try {
          // Use a lightweight call to verify API connectivity
          // If selfFingerprint is set, fetch own identity as the health check
          if (ctx.config.selfFingerprint) {
            const result = await getIdentity(
              { fingerprint: ctx.config.selfFingerprint },
              ctx,
            );
            if (result.success) {
              return `AIP API: connected\nAgent: ${ctx.config.selfFingerprint}\nState: ${result.data?.state ?? 'unknown'}`;
            }
            return `AIP API: error — ${result.error?.message ?? 'unknown error'}`;
          }
          // Without selfFingerprint, just confirm the client was initialized
          return 'AIP API: configured (no selfFingerprint set — cannot verify connectivity)';
        } catch (err) {
          return `AIP API: unreachable — ${err instanceof Error ? err.message : 'unknown error'}`;
        }
      });

      // aip whoami — display own identity
      registrar.command('whoami', 'Display this agent\'s identity and reputation', async () => {
        if (!ctx.config.selfFingerprint) {
          return 'Error: selfFingerprint not configured. Set it in plugin config to use this command.';
        }

        try {
          const [identityResult, reputationResult] = await Promise.all([
            getIdentity({ fingerprint: ctx.config.selfFingerprint }, ctx),
            getReputation({ fingerprint: ctx.config.selfFingerprint }, ctx),
          ]);

          const lines: string[] = [];

          if (identityResult.success && identityResult.data) {
            const id = identityResult.data;
            lines.push(`Fingerprint: ${id.fingerprint}`);
            lines.push(`DID:         ${id.ownerDID}`);
            lines.push(`TBA:         ${id.tbaAddress}`);
            lines.push(`State:       ${id.state}`);
            if (id.metadata?.name) {
              lines.push(`Name:        ${id.metadata.name}`);
            }
            lines.push(`Created:     ${id.createdAt}`);
          } else {
            lines.push(`Error fetching identity: ${identityResult.error?.message ?? 'unknown'}`);
          }

          if (reputationResult.success && reputationResult.data) {
            const rep = reputationResult.data;
            lines.push('');
            lines.push(`Reputation:  ${rep.compositeScore}/1000 (${rep.tier})`);
            lines.push(`Decay:       ${rep.decayActive ? 'active' : 'none'}`);
            lines.push(`Updated:     ${rep.lastUpdated}`);
          }

          return lines.join('\n');
        } catch (err) {
          return `Error: ${err instanceof Error ? err.message : 'unknown error'}`;
        }
      });

      // aip lookup <fingerprint> — look up any agent
      registrar.command(
        'lookup <fingerprint>',
        'Look up any agent by fingerprint',
        async (args: { fingerprint: string }) => {
          try {
            const [identityResult, reputationResult] = await Promise.all([
              getIdentity({ fingerprint: args.fingerprint }, ctx),
              getReputation({ fingerprint: args.fingerprint }, ctx),
            ]);

            const lines: string[] = [];

            if (identityResult.success && identityResult.data) {
              const id = identityResult.data;
              lines.push(`Fingerprint: ${id.fingerprint}`);
              lines.push(`DID:         ${id.ownerDID}`);
              lines.push(`TBA:         ${id.tbaAddress}`);
              lines.push(`State:       ${id.state}`);
              if (id.metadata?.name) {
                lines.push(`Name:        ${id.metadata.name}`);
              }
              lines.push(`Created:     ${id.createdAt}`);
            } else {
              return `Agent not found: ${identityResult.error?.message ?? 'unknown error'}`;
            }

            if (reputationResult.success && reputationResult.data) {
              const rep = reputationResult.data;
              lines.push('');
              lines.push(`Reputation:  ${rep.compositeScore}/1000 (${rep.tier})`);
              lines.push(`Decay:       ${rep.decayActive ? 'active' : 'none'}`);
              lines.push(`Updated:     ${rep.lastUpdated}`);
            }

            return lines.join('\n');
          } catch (err) {
            return `Error: ${err instanceof Error ? err.message : 'unknown error'}`;
          }
        },
      );
    },
    {
      descriptors: [
        {
          name: 'aip',
          description: 'Agent Identity Protocol — manage and inspect AI agent identities',
          hasSubcommands: true,
        },
      ],
    },
  );
}
