import { GraphInputSchema, type GraphInput } from '../schemas/inputs.js';
import type { ToolHandler } from './types.js';

export interface GraphOutput {
  centerNode: string;
  depth: number;
  nodeCount: number;
  edgeCount: number;
  nodes: Array<{ id: string; type: string; reputationScore?: number }>;
  edges: Array<{ from: string; to: string; type: string; weight: number }>;
}

export const getGraph: ToolHandler<GraphInput, GraphOutput> = async (input, ctx) => {
  const start = Date.now();
  const parsed = GraphInputSchema.parse(input);

  try {
    const graph = await ctx.client.getGraph(
      parsed.fingerprint as `0x${string}`,
      parsed.depth,
    );

    return {
      success: true,
      data: {
        centerNode: graph.centerNode,
        depth: graph.depth,
        nodeCount: graph.nodes.length,
        edgeCount: graph.edges.length,
        nodes: graph.nodes.map((n) => ({
          id: n.id,
          type: n.type,
          reputationScore: n.reputationScore,
        })),
        edges: graph.edges.map((e) => ({
          from: e.from,
          to: e.to,
          type: e.type,
          weight: e.weight,
        })),
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  } catch (err) {
    return {
      success: false,
      error: {
        code: 'GRAPH_FETCH_FAILED',
        message: err instanceof Error ? err.message : 'Failed to fetch graph',
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  }
};
