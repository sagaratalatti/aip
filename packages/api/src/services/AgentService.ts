import type { CreateAgentInput, AgentDetails, Fingerprint, PaginatedResult } from '@aip/shared';
import type { AgentRepository, AgentRow } from '../repositories/AgentRepository.js';
import type { CacheRepository } from '../repositories/CacheRepository.js';
import type { FingerprintService } from './FingerprintService.js';
import type { IpfsService } from './IpfsService.js';
import { ApiError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

const AGENT_CACHE_TTL = 60; // seconds

export class AgentService {
  constructor(
    private agentRepo: AgentRepository,
    private cache: CacheRepository,
    private fingerprintService: FingerprintService,
    private ipfsService: IpfsService,
  ) {}

  async createAgent(
    input: CreateAgentInput,
    ownerDID: string,
  ): Promise<AgentDetails> {
    logger.info({ ownerDID }, 'Creating agent');

    // 1. Compute hashes
    const soulHash = this.fingerprintService.computeSoulHash(input.soulMd);
    const identityHash = this.fingerprintService.computeIdentityHash(input.identityMd);
    const modelConfigHash = this.fingerprintService.computeModelConfigHash(input.modelConfig);
    const salt = this.fingerprintService.generateSalt();

    // 2. Upload metadata to IPFS
    const metadata = {
      name: input.name || 'Unnamed Agent',
      description: input.description || '',
      soulMd: input.soulMd,
      identityMd: input.identityMd,
      modelConfig: input.modelConfig,
    };
    const { uri: metadataURI } = await this.ipfsService.uploadJSON(metadata, input.name);

    // 3. In a full implementation, we would call the smart contract here:
    //    AgentRegistry.createAgent(soulHash, identityHash, modelConfigHash, ownerDID, salt, metadataURI)
    //    For now, we compute the fingerprint off-chain and store in database
    const { keccak256, encodePacked } = await import('viem');
    const timestamp = BigInt(Math.floor(Date.now() / 1000));
    const fingerprint = keccak256(
      encodePacked(
        ['bytes32', 'bytes32', 'bytes32', 'string', 'uint256', 'bytes32'],
        [soulHash, identityHash, modelConfigHash, ownerDID, timestamp, salt],
      ),
    );

    const tokenId = BigInt(fingerprint).toString();
    // TBA address would be computed deterministically via CREATE2 — placeholder
    const tbaAddress = `0x${'0'.repeat(40)}`;

    // 4. Store in database
    await this.agentRepo.insert({
      fingerprint,
      ownerDID,
      metadataURI,
      tbaAddress,
      tokenId,
      soulHash,
      identityHash,
      modelConfig: modelConfigHash,
    });

    const agent: AgentDetails = {
      fingerprint: fingerprint as Fingerprint,
      ownerDID,
      tbaAddress: tbaAddress as `0x${string}`,
      tokenId: BigInt(tokenId),
      metadataURI,
      createdAt: Number(timestamp),
      state: 0, // Active
      soulHash: soulHash as `0x${string}`,
      identityHash: identityHash as `0x${string}`,
      modelConfig: modelConfigHash as `0x${string}`,
      metadata,
    };

    logger.info({ fingerprint }, 'Agent created');
    return agent;
  }

  async getAgent(fingerprint: string): Promise<AgentDetails> {
    // Check cache first
    const cached = await this.cache.get<AgentDetails>(`agent:${fingerprint}`);
    if (cached) return cached;

    const row = await this.agentRepo.findByFingerprint(fingerprint);
    if (!row) throw ApiError.notFound(fingerprint);

    const agent = this.rowToAgentDetails(row);

    // Cache the result
    await this.cache.set(`agent:${fingerprint}`, agent, AGENT_CACHE_TTL);
    return agent;
  }

  async getAgentsByOwner(
    ownerDID: string,
    offset = 0,
    limit = 20,
  ): Promise<PaginatedResult<AgentDetails>> {
    const result = await this.agentRepo.findByOwnerDID(ownerDID, offset, limit);
    return {
      ...result,
      items: result.items.map((row) => this.rowToAgentDetails(row)),
    };
  }

  private rowToAgentDetails(row: AgentRow): AgentDetails {
    return {
      fingerprint: row.fingerprint as Fingerprint,
      ownerDID: row.owner_did,
      tbaAddress: (row.tba_address || `0x${'0'.repeat(40)}`) as `0x${string}`,
      tokenId: BigInt(row.token_id || '0'),
      metadataURI: row.metadata_uri || '',
      createdAt: new Date(row.created_at).getTime() / 1000,
      state: row.state as 0 | 1 | 2 | 3,
      soulHash: (row.soul_hash || `0x${'0'.repeat(64)}`) as `0x${string}`,
      identityHash: (row.identity_hash || `0x${'0'.repeat(64)}`) as `0x${string}`,
      modelConfig: (row.model_config || `0x${'0'.repeat(64)}`) as `0x${string}`,
    };
  }
}
