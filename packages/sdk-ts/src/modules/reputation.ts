import type { ReputationScore, Fingerprint } from '@aip/shared';
import type { HttpTransport } from '../transport/HttpTransport.js';
import type { LocalCache } from '../cache/LocalCache.js';

const REPUTATION_CACHE_TTL = 30_000; // 30 seconds

export class ReputationModule {
  constructor(
    private http: HttpTransport,
    private cache: LocalCache,
  ) {}

  async getReputation(fingerprint: Fingerprint): Promise<ReputationScore> {
    const cached = this.cache.get<ReputationScore>(`reputation:${fingerprint}`);
    if (cached) return cached;

    const score = await this.http.get<ReputationScore>(
      `/v1/agents/${fingerprint}/reputation`,
    );
    this.cache.set(`reputation:${fingerprint}`, score, REPUTATION_CACHE_TTL);
    return score;
  }
}
