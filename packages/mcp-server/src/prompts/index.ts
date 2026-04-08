import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

export function registerPrompts(server: McpServer) {
  // Verify Agent prompt
  server.prompt(
    'verify-agent',
    'Verify an AI agent\'s identity, reputation, and lifecycle status',
    { fingerprint: z.string().describe('Agent fingerprint to verify') },
    (params) => {
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                `Please verify the AI agent with fingerprint \`${params.fingerprint}\`.`,
                '',
                'Steps:',
                `1. Call **aip_identity** with fingerprint \`${params.fingerprint}\` to get the agent's on-chain identity`,
                `2. Call **aip_reputation** with fingerprint \`${params.fingerprint}\` to get the agent's KYA reputation score`,
                `3. Call **aip_lifecycle** with fingerprint \`${params.fingerprint}\` to get the agent's current state`,
                '',
                'Then provide a summary including:',
                '- Agent name and DID',
                '- Current lifecycle state (Active/Inactive/Suspended/Dead)',
                '- Reputation score and tier with metric breakdown',
                '- Token-bound account address',
                '- Any concerns or red flags',
              ].join('\n'),
            },
          },
        ],
      };
    },
  );

  // Assess Trust prompt
  server.prompt(
    'assess-trust',
    'Assess the trust relationship between two AI agents',
    {
      fromFingerprint: z.string().describe('Source agent fingerprint'),
      toFingerprint: z.string().describe('Target agent fingerprint'),
    },
    (params) => {
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                `Please assess the trust relationship between these two agents:`,
                `- **From**: \`${params.fromFingerprint}\``,
                `- **To**: \`${params.toFingerprint}\``,
                '',
                'Steps:',
                `1. Call **aip_trust_path** with fromFingerprint \`${params.fromFingerprint}\` and toFingerprint \`${params.toFingerprint}\``,
                `2. Call **aip_reputation** for \`${params.fromFingerprint}\` (source agent)`,
                `3. Call **aip_reputation** for \`${params.toFingerprint}\` (target agent)`,
                '',
                'Then provide a trust assessment including:',
                '- Whether a trust path exists and the path details',
                '- Trust score with decay analysis',
                '- Reputation comparison of both agents',
                '- Overall trust recommendation (high/medium/low/none)',
              ].join('\n'),
            },
          },
        ],
      };
    },
  );

  // Register Self prompt
  server.prompt(
    'register-self',
    'Guided wizard to register a new AI agent on-chain',
    {
      ownerDID: z.string().describe('DID of the agent owner'),
      name: z.string().describe('Display name for the agent'),
    },
    (params) => {
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                `I want to register a new AI agent on-chain.`,
                '',
                `- **Owner DID**: \`${params.ownerDID}\``,
                `- **Name**: ${params.name}`,
                '',
                'Please guide me through registration by collecting the following information:',
                '',
                '1. **Soul Markdown** — the agent\'s core purpose, values, and personality (this becomes part of the fingerprint and cannot change)',
                '2. **Identity Markdown** — the agent\'s public-facing description',
                '3. **Model Configuration**:',
                '   - Model name (e.g. claude-3-opus)',
                '   - Model version',
                '   - Provider (e.g. anthropic, openai)',
                '   - List of capabilities',
                '4. **Description** — optional short description',
                '',
                'Once I provide these details, call **aip_register** with all the information to create the agent identity.',
                '',
                'After registration, show me the resulting fingerprint, token-bound account address, and token ID.',
              ].join('\n'),
            },
          },
        ],
      };
    },
  );
}
