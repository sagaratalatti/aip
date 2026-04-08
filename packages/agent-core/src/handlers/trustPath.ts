import { TrustPathInputSchema, type TrustPathInput } from '../schemas/inputs.js';
import type { ToolHandler } from './types.js';

export interface TrustPathOutput {
  found: boolean;
  path: string[];
  score: number;
  hops: number;
}

export const getTrustPath: ToolHandler<TrustPathInput, TrustPathOutput> = async (input, ctx) => {
  const start = Date.now();
  const parsed = TrustPathInputSchema.parse(input);

  try {
    // Get graph for the source agent at max depth to find the target
    const graph = await ctx.client.getGraph(parsed.fromFingerprint as `0x${string}`, 3);

    // BFS to find path to target
    const targetId = parsed.toFingerprint;
    const sourceId = parsed.fromFingerprint;

    const adjacency = new Map<string, string[]>();
    for (const edge of graph.edges) {
      if (!adjacency.has(edge.from)) adjacency.set(edge.from, []);
      adjacency.get(edge.from)!.push(edge.to);
    }

    // BFS
    const visited = new Set<string>([sourceId]);
    const parent = new Map<string, string>();
    const queue = [sourceId];

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current === targetId) break;

      for (const neighbor of adjacency.get(current) ?? []) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          parent.set(neighbor, current);
          queue.push(neighbor);
        }
      }
    }

    if (!parent.has(targetId) && sourceId !== targetId) {
      return {
        success: true,
        data: { found: false, path: [], score: 0, hops: 0 },
        metadata: { cached: false, latencyMs: Date.now() - start },
      };
    }

    // Reconstruct path
    const path: string[] = [];
    let current = targetId;
    while (current !== sourceId) {
      path.unshift(current);
      current = parent.get(current)!;
    }
    path.unshift(sourceId);

    const hops = path.length - 1;
    const score = Math.pow(0.8, hops); // 0.8 decay per hop

    return {
      success: true,
      data: { found: true, path, score: Math.round(score * 1000) / 1000, hops },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  } catch (err) {
    return {
      success: false,
      error: {
        code: 'TRUST_PATH_FAILED',
        message: err instanceof Error ? err.message : 'Failed to compute trust path',
      },
      metadata: { cached: false, latencyMs: Date.now() - start },
    };
  }
};
