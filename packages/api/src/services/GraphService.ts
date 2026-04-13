import type { SupabaseClient } from '@supabase/supabase-js';
import type { CacheRepository } from '../repositories/CacheRepository.js';
import { TRUST_PATH_DECAY_FACTOR, MAX_TRUST_PATH_HOPS } from '@aip/shared';

export interface GraphNode {
  id: string;
  type: 'agent' | 'human' | 'service';
  fingerprint?: string;
  did?: string;
  reputationScore?: number;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  type: string;
  weight: number;
  timestamp: number;
  metadata?: Record<string, unknown>;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  depth: number;
  centerNode: string;
}

export interface TrustPath {
  path: string[];
  score: number;
  hops: number;
}

const GRAPH_CACHE_TTL = 120; // 2 minutes

export class GraphService {
  constructor(
    private supabase: SupabaseClient,
    private cache: CacheRepository,
  ) {}

  async getConnections(fingerprint: string, depth: number = 1): Promise<GraphData> {
    const cacheKey = `graph:${fingerprint}:${depth}`;
    const cached = await this.cache.get<GraphData>(cacheKey);
    if (cached) return cached;

    const nodes = new Map<string, GraphNode>();
    const edges: GraphEdge[] = [];
    const visited = new Set<string>();

    await this.traverseGraph(fingerprint, depth, 0, nodes, edges, visited);

    const result: GraphData = {
      nodes: Array.from(nodes.values()),
      edges,
      depth,
      centerNode: fingerprint,
    };

    await this.cache.set(cacheKey, result, GRAPH_CACHE_TTL);
    return result;
  }

  private async traverseGraph(
    nodeId: string,
    maxDepth: number,
    currentDepth: number,
    nodes: Map<string, GraphNode>,
    edges: GraphEdge[],
    visited: Set<string>,
  ): Promise<void> {
    if (currentDepth >= maxDepth || visited.has(nodeId)) return;
    visited.add(nodeId);

    // Add the node
    if (!nodes.has(nodeId)) {
      const agent = await this.getAgentNode(nodeId);
      if (agent) nodes.set(nodeId, agent);
    }

    // Fetch edges from this node
    const { data: outEdges } = await this.supabase
      .from('graph_edges')
      .select('*')
      .eq('from_node', nodeId)
      .limit(50);

    const { data: inEdges } = await this.supabase
      .from('graph_edges')
      .select('*')
      .eq('to_node', nodeId)
      .limit(50);

    const allEdges = [...(outEdges || []), ...(inEdges || [])];

    for (const edge of allEdges) {
      edges.push({
        id: edge.id,
        from: edge.from_node,
        to: edge.to_node,
        type: edge.edge_type,
        weight: edge.weight,
        timestamp: new Date(edge.created_at).getTime() / 1000,
        metadata: edge.metadata,
      });

      // Traverse connected nodes
      const connectedId = edge.from_node === nodeId ? edge.to_node : edge.from_node;
      await this.traverseGraph(connectedId, maxDepth, currentDepth + 1, nodes, edges, visited);
    }
  }

  async computeTrustPath(fromFingerprint: string, toFingerprint: string): Promise<TrustPath | null> {
    // BFS to find shortest path
    const queue: { node: string; path: string[]; score: number }[] = [
      { node: fromFingerprint, path: [fromFingerprint], score: 1.0 },
    ];
    const visited = new Set<string>();

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current.node === toFingerprint) {
        return {
          path: current.path,
          score: current.score,
          hops: current.path.length - 1,
        };
      }

      if (visited.has(current.node) || current.path.length > MAX_TRUST_PATH_HOPS) continue;
      visited.add(current.node);

      const { data: edges } = await this.supabase
        .from('graph_edges')
        .select('*')
        .eq('from_node', current.node)
        .eq('edge_type', 'INTERACTED_WITH');

      for (const edge of edges || []) {
        if (!visited.has(edge.to_node)) {
          const edgeScore = edge.weight || 1.0;
          const decayedScore = current.score * edgeScore * TRUST_PATH_DECAY_FACTOR;
          queue.push({
            node: edge.to_node,
            path: [...current.path, edge.to_node],
            score: decayedScore,
          });
        }
      }
    }

    return null; // No path found
  }

  async logInteraction(
    fromFingerprint: string,
    toFingerprint: string,
    interactionType: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    // Upsert edge
    const { data: existing } = await this.supabase
      .from('graph_edges')
      .select('id, weight')
      .eq('from_node', fromFingerprint)
      .eq('to_node', toFingerprint)
      .eq('edge_type', 'INTERACTED_WITH')
      .single();

    if (existing) {
      await this.supabase
        .from('graph_edges')
        .update({ weight: (existing.weight || 1) + 1, metadata })
        .eq('id', existing.id);
    } else {
      await this.supabase.from('graph_edges').insert({
        from_node: fromFingerprint,
        from_type: 'agent',
        to_node: toFingerprint,
        to_type: 'agent',
        edge_type: interactionType,
        weight: 1.0,
        metadata,
      });
    }

    // Invalidate cache
    await this.cache.invalidate(`graph:${fromFingerprint}:*`);
    await this.cache.invalidate(`graph:${toFingerprint}:*`);
  }

  /**
   * Record a SPAWNED_BY relationship between a child agent and its parent.
   * This creates a directed edge: child --SPAWNED_BY--> parent.
   */
  async logSpawning(
    childFingerprint: string,
    parentFingerprint: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await this.supabase.from('graph_edges').insert({
      from_node: childFingerprint,
      from_type: 'agent',
      to_node: parentFingerprint,
      to_type: 'agent',
      edge_type: 'SPAWNED_BY',
      weight: 1.0,
      metadata,
    });

    await this.cache.invalidate(`graph:${childFingerprint}:*`);
    await this.cache.invalidate(`graph:${parentFingerprint}:*`);
  }

  /**
   * Record an OWNED_BY relationship between an agent and its device/owner.
   * This creates a directed edge: agent --OWNED_BY--> device/owner DID.
   * The owner node is created as a 'human' node type.
   */
  async logOwnership(
    agentFingerprint: string,
    ownerDID: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await this.supabase.from('graph_edges').insert({
      from_node: agentFingerprint,
      from_type: 'agent',
      to_node: ownerDID,
      to_type: 'human',
      edge_type: 'OWNED_BY',
      weight: 1.0,
      metadata,
    });

    await this.cache.invalidate(`graph:${agentFingerprint}:*`);
  }

  /**
   * Get all agents spawned by a parent agent (direct children).
   */
  async getSpawnedAgents(parentFingerprint: string): Promise<string[]> {
    const { data } = await this.supabase
      .from('graph_edges')
      .select('from_node')
      .eq('to_node', parentFingerprint)
      .eq('edge_type', 'SPAWNED_BY');

    return (data || []).map((row) => row.from_node);
  }

  /**
   * Get the parent agent of a spawned agent (if any).
   */
  async getParentAgent(childFingerprint: string): Promise<string | null> {
    const { data } = await this.supabase
      .from('graph_edges')
      .select('to_node')
      .eq('from_node', childFingerprint)
      .eq('edge_type', 'SPAWNED_BY')
      .single();

    return data?.to_node || null;
  }

  /**
   * Get all agents owned by a device/owner DID.
   */
  async getAgentsByDeviceDID(ownerDID: string): Promise<string[]> {
    const { data } = await this.supabase
      .from('graph_edges')
      .select('from_node')
      .eq('to_node', ownerDID)
      .eq('edge_type', 'OWNED_BY');

    return (data || []).map((row) => row.from_node);
  }

  private async getAgentNode(fingerprint: string): Promise<GraphNode | null> {
    const { data } = await this.supabase
      .from('agents')
      .select('fingerprint, owner_did, reputation_score')
      .eq('fingerprint', fingerprint)
      .single();

    if (!data) return null;
    return {
      id: fingerprint,
      type: 'agent',
      fingerprint: data.fingerprint,
      did: data.owner_did,
      reputationScore: data.reputation_score,
    };
  }
}
