import type {
  AgentDetails,
  CreateAgentInput,
  Fingerprint,
  PaginatedResult,
} from '@aip/shared';
import type { HttpTransport } from '../transport/HttpTransport.js';
import type { LocalCache } from '../cache/LocalCache.js';
import { computeSoulHash, computeIdentityHash, computeModelConfigHash } from '../utils/fingerprint.js';
import { validateDID } from '../utils/did.js';

const AGENT_CACHE_TTL = 60_000; // 60 seconds

export class AgentModule {
  constructor(
    private http: HttpTransport,
    private cache: LocalCache,
  ) {}

  async createAgent(
    input: CreateAgentInput & { ownerDID: string },
  ): Promise<AgentDetails> {
    validateDID(input.ownerDID);

    // Pre-compute hashes for local validation
    computeSoulHash(input.soulMd);
    computeIdentityHash(input.identityMd);
    computeModelConfigHash(input.modelConfig);

    const result = await this.http.post<AgentDetails>('/v1/agents', {
      soulMd: input.soulMd,
      identityMd: input.identityMd,
      modelConfig: input.modelConfig,
      ownerDID: input.ownerDID,
      name: input.name,
      description: input.description,
    });

    // Cache the newly created agent
    this.cache.set(`agent:${result.fingerprint}`, result, AGENT_CACHE_TTL);
    return result;
  }

  async getAgent(fingerprint: Fingerprint): Promise<AgentDetails> {
    const cached = this.cache.get<AgentDetails>(`agent:${fingerprint}`);
    if (cached) return cached;

    const agent = await this.http.get<AgentDetails>(`/v1/agents/${fingerprint}`);
    this.cache.set(`agent:${fingerprint}`, agent, AGENT_CACHE_TTL);
    return agent;
  }

  async getAgentsByOwner(
    ownerDID: string,
    offset = 0,
    limit = 20,
  ): Promise<PaginatedResult<AgentDetails>> {
    return this.http.get<PaginatedResult<AgentDetails>>('/v1/agents', {
      ownerDID,
      offset: String(offset),
      limit: String(limit),
    });
  }
}
