import type {
  AgentDetails,
  CreateAgentInput,
  Fingerprint,
  GraphData,
  LifecycleState,
  PaginatedResult,
  ReputationScore,
  SIWAChallenge,
  SIWAVerification,
  TxReceipt,
} from '@aip/shared';
import { CHAINS, type ChainKey } from '@aip/shared';
import { HttpTransport } from './transport/HttpTransport.js';
import { ChainTransport } from './transport/ChainTransport.js';
import { LocalCache } from './cache/LocalCache.js';
import { AgentModule } from './modules/agent.js';
import { AuthModule } from './modules/auth.js';
import { ReputationModule } from './modules/reputation.js';
import { GraphModule } from './modules/graph.js';
import { LifecycleModule } from './modules/lifecycle.js';
import { SigningModule } from './modules/signing.js';

export interface AIPConfig {
  apiKey: string;
  apiUrl?: string;
  network?: 'mainnet' | 'testnet' | 'localhost';
  rpcUrl?: string;
}

const NETWORK_MAP: Record<string, ChainKey> = {
  mainnet: 'arbitrumOne',
  testnet: 'arbitrumSepolia',
  localhost: 'localhost',
};

export class AIPClient {
  private agent: AgentModule;
  private auth: AuthModule;
  private reputation: ReputationModule;
  private graph: GraphModule;
  private lifecycle: LifecycleModule;
  private signing: SigningModule;
  private cache: LocalCache;

  private constructor(
    http: HttpTransport,
    _chain: ChainTransport,
    cache: LocalCache,
  ) {
    this.cache = cache;
    this.agent = new AgentModule(http, cache);
    this.auth = new AuthModule(http);
    this.reputation = new ReputationModule(http, cache);
    this.graph = new GraphModule(http, cache);
    this.lifecycle = new LifecycleModule(http, cache);
    this.signing = new SigningModule(http);
  }

  static create(config: AIPConfig): AIPClient {
    const networkKey = NETWORK_MAP[config.network || 'testnet'];
    const chain = CHAINS[networkKey];

    const http = new HttpTransport({
      baseUrl: config.apiUrl || 'http://localhost:3001',
      apiKey: config.apiKey,
    });

    const chainTransport = new ChainTransport({
      chainId: chain.id,
      rpcUrl: config.rpcUrl || chain.rpcUrl,
    });

    const cache = new LocalCache();

    return new AIPClient(http, chainTransport, cache);
  }

  // ── Agent Operations ──

  async createAgent(
    input: CreateAgentInput & { ownerDID: string },
  ): Promise<AgentDetails> {
    return this.agent.createAgent(input);
  }

  async getAgent(fingerprint: Fingerprint): Promise<AgentDetails> {
    return this.agent.getAgent(fingerprint);
  }

  async getAgentsByOwner(
    ownerDID: string,
    offset?: number,
    limit?: number,
  ): Promise<PaginatedResult<AgentDetails>> {
    return this.agent.getAgentsByOwner(ownerDID, offset, limit);
  }

  // ── Authentication (SIWA) ──

  async authenticate(
    params: { domain: string; agentDID: string; capabilities: string[] },
    signer: (message: string) => Promise<`0x${string}`>,
  ): Promise<{ sessionId: string; agentDID: string; capabilities: string[]; expiresAt: string }> {
    return this.auth.authenticate(params, signer);
  }

  async getChallenge(params: {
    domain: string;
    agentDID: string;
    capabilities: string[];
  }): Promise<{ challenge: SIWAChallenge; message: string }> {
    return this.auth.getChallenge(params);
  }

  async verifyAuthentication(
    message: string,
    signature: `0x${string}`,
    nonce: string,
  ): Promise<SIWAVerification> {
    return this.auth.verify(message, signature, nonce);
  }

  // ── Reputation ──

  async getReputation(fingerprint: Fingerprint): Promise<ReputationScore> {
    return this.reputation.getReputation(fingerprint);
  }

  // ── Signing ──

  async signMessage(fingerprint: Fingerprint, message: string): Promise<{ signature: `0x${string}` }> {
    return this.signing.signMessage({ fingerprint, message });
  }

  async sendTransaction(params: {
    fingerprint: Fingerprint;
    to: `0x${string}`;
    value?: bigint;
    data?: `0x${string}`;
  }): Promise<TxReceipt> {
    return this.signing.sendTransaction(params);
  }

  // ── Graph ──

  async getGraph(fingerprint: Fingerprint, depth?: number): Promise<GraphData> {
    return this.graph.getConnections(fingerprint, depth);
  }

  // ── Lifecycle ──

  async getState(fingerprint: Fingerprint): Promise<LifecycleState> {
    return this.lifecycle.getState(fingerprint);
  }

  // ── Cache Management ──

  clearCache(): void {
    this.cache.clear();
  }
}
