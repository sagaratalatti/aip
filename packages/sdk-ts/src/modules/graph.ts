import type { GraphData, Fingerprint } from '@aip/shared';
import type { HttpTransport } from '../transport/HttpTransport.js';
import type { LocalCache } from '../cache/LocalCache.js';

const GRAPH_CACHE_TTL = 120_000; // 2 minutes

export class GraphModule {
  constructor(
    private http: HttpTransport,
    private cache: LocalCache,
  ) {}

  async getConnections(fingerprint: Fingerprint, depth = 1): Promise<GraphData> {
    const cacheKey = `graph:${fingerprint}:${depth}`;
    const cached = this.cache.get<GraphData>(cacheKey);
    if (cached) return cached;

    const data = await this.http.get<GraphData>(
      `/v1/graph/${fingerprint}/connections`,
      { depth: String(depth) },
    );
    this.cache.set(cacheKey, data, GRAPH_CACHE_TTL);
    return data;
  }
}
