import { ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { getIdentity, getReputation, getGraph, type ToolContext } from '@aip/agent-core';

export function registerResources(server: McpServer, ctx: ToolContext) {
  // Agent identity resource
  server.resource(
    'agent-identity',
    new ResourceTemplate('aip://agents/{fingerprint}', { list: undefined }),
    async (uri, params) => {
      const fingerprint = params.fingerprint as string;
      const result = await getIdentity({ fingerprint }, ctx);

      if (!result.success || !result.data) {
        return {
          contents: [{
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify({ error: result.error?.message ?? 'Agent not found' }),
          }],
        };
      }

      return {
        contents: [{
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(result.data, null, 2),
        }],
      };
    },
  );

  // Agent reputation resource
  server.resource(
    'agent-reputation',
    new ResourceTemplate('aip://reputation/{fingerprint}', { list: undefined }),
    async (uri, params) => {
      const fingerprint = params.fingerprint as string;
      const result = await getReputation({ fingerprint }, ctx);

      if (!result.success || !result.data) {
        return {
          contents: [{
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify({ error: result.error?.message ?? 'Reputation not found' }),
          }],
        };
      }

      return {
        contents: [{
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(result.data, null, 2),
        }],
      };
    },
  );

  // Agent graph resource
  server.resource(
    'agent-graph',
    new ResourceTemplate('aip://graph/{fingerprint}', { list: undefined }),
    async (uri, params) => {
      const fingerprint = params.fingerprint as string;
      const result = await getGraph({ fingerprint, depth: 1 }, ctx);

      if (!result.success || !result.data) {
        return {
          contents: [{
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify({ error: result.error?.message ?? 'Graph not found' }),
          }],
        };
      }

      return {
        contents: [{
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(result.data, null, 2),
        }],
      };
    },
  );
}
