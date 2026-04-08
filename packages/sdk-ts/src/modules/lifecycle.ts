import type { LifecycleState, Fingerprint } from '@aip/shared';
import type { HttpTransport } from '../transport/HttpTransport.js';
import type { LocalCache } from '../cache/LocalCache.js';

const STATE_CACHE_TTL = 10_000; // 10 seconds

export class LifecycleModule {
  constructor(
    private http: HttpTransport,
    private cache: LocalCache,
  ) {}

  async getState(fingerprint: Fingerprint): Promise<LifecycleState> {
    const cached = this.cache.get<LifecycleState>(`state:${fingerprint}`);
    if (cached !== null) return cached;

    const agent = await this.http.get<{ state: LifecycleState }>(
      `/v1/agents/${fingerprint}`,
    );
    this.cache.set(`state:${fingerprint}`, agent.state, STATE_CACHE_TTL);
    return agent.state;
  }
}
