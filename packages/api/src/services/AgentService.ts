import type { CreateAgentInput, AgentDetails, AgentMetadata, Fingerprint, PaginatedResult } from '@aip/shared';
import type { AgentRepository, AgentRow } from '../repositories/AgentRepository.js';
import type { CacheRepository } from '../repositories/CacheRepository.js';
import type { FingerprintService } from './FingerprintService.js';
import type { IpfsService } from './IpfsService.js';
import type { GraphService } from './GraphService.js';
import type { PublicClient, WalletClient } from 'viem';
import { ApiError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { AgentRegistryABI } from '../contracts/AgentRegistryABI.js';

const AGENT_CACHE_TTL = 60; // seconds

export class AgentService {
  constructor(
    private agentRepo: AgentRepository,
    private cache: CacheRepository,
    private fingerprintService: FingerprintService,
    private ipfsService: IpfsService,
    private graphService: GraphService,
    private publicClient?: PublicClient,
    private walletClient?: WalletClient,
    private registryAddress?: `0x${string}`,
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
    const metadata: AgentMetadata = {
      name: input.name || 'Unnamed Agent',
      description: input.description || '',
      soulMd: input.soulMd,
      identityMd: input.identityMd,
      modelConfig: input.modelConfig,
    };
    const { uri: metadataURI } = await this.ipfsService.uploadJSON(
      metadata as unknown as Record<string, unknown>, input.name,
    );

    // 3. Create agent on-chain or off-chain
    let agent: AgentDetails;

    if (this.walletClient && this.publicClient && this.registryAddress) {
      agent = await this.createAgentOnChain(
        soulHash, identityHash, modelConfigHash, ownerDID, salt, metadataURI, metadata,
        input.ownerAddress,
      );
    } else {
      logger.warn('No wallet client configured — creating agent off-chain only');
      agent = await this.createAgentOffChain(
        soulHash, identityHash, modelConfigHash, ownerDID, salt, metadataURI, metadata,
      );
    }

    // 4. Create graph edges for hierarchy and ownership
    await this.createGraphEdges(agent.fingerprint, ownerDID, input.parentFingerprint, input.deviceId);

    return agent;
  }

  /**
   * Create SPAWNED_BY and OWNED_BY edges in the trust graph.
   * - If parentFingerprint is provided, creates child --SPAWNED_BY--> parent
   * - Always creates agent --OWNED_BY--> ownerDID (or deviceDID if deviceId provided)
   */
  private async createGraphEdges(
    fingerprint: string,
    ownerDID: string,
    parentFingerprint?: `0x${string}`,
    deviceId?: string,
  ): Promise<void> {
    // SPAWNED_BY: child agent → parent agent
    if (parentFingerprint) {
      try {
        await this.graphService.logSpawning(fingerprint, parentFingerprint, {
          createdAt: new Date().toISOString(),
        });
        logger.info(
          { child: fingerprint, parent: parentFingerprint },
          'SPAWNED_BY edge created',
        );
      } catch (err) {
        logger.warn({ err, child: fingerprint, parent: parentFingerprint }, 'Failed to create SPAWNED_BY edge');
      }
    }

    // OWNED_BY: agent → device DID or owner DID
    const ownerNode = deviceId ? `did:device:${deviceId}` : ownerDID;
    try {
      await this.graphService.logOwnership(fingerprint, ownerNode, {
        deviceId,
        ownerDID,
        createdAt: new Date().toISOString(),
      });
      logger.info(
        { agent: fingerprint, owner: ownerNode },
        'OWNED_BY edge created',
      );
    } catch (err) {
      logger.warn({ err, agent: fingerprint, owner: ownerNode }, 'Failed to create OWNED_BY edge');
    }
  }

  private async createAgentOnChain(
    soulHash: `0x${string}`,
    identityHash: `0x${string}`,
    modelConfigHash: `0x${string}`,
    ownerDID: string,
    salt: `0x${string}`,
    metadataURI: string,
    metadata: AgentMetadata,
    ownerAddress?: `0x${string}`,
  ): Promise<AgentDetails> {
    const publicClient = this.publicClient!;
    const walletClient = this.walletClient!;
    const registryAddress = this.registryAddress!;
    const { parseEventLogs } = await import('viem');

    // When ownerAddress is provided, use createAgentFor to mint the NFT
    // directly to the operator's wallet. The operator controls the TBA.
    // When not provided, mint to deployer as custodian.
    const useCreateFor = !!ownerAddress;
    const fnName = useCreateFor ? 'createAgentFor' as const : 'createAgent' as const;
    const args = useCreateFor
      ? [ownerAddress!, soulHash, identityHash, modelConfigHash, ownerDID, salt, metadataURI] as const
      : [soulHash, identityHash, modelConfigHash, ownerDID, salt, metadataURI] as const;

    logger.info(
      { ownerAddress: ownerAddress || 'deployer', fn: fnName },
      'Simulating on-chain agent creation',
    );

    // Simulate first
    await publicClient.simulateContract({
      address: registryAddress,
      abi: AgentRegistryABI,
      functionName: fnName,
      args,
      account: walletClient.account!,
    } as any);

    // Send the transaction
    const txHash = await walletClient.writeContract({
      address: registryAddress,
      abi: AgentRegistryABI,
      functionName: fnName,
      args,
      chain: walletClient.chain,
      account: walletClient.account!,
    } as any);

    logger.info({ txHash }, 'Transaction sent, waiting for receipt');

    const receipt = await publicClient.waitForTransactionReceipt({
      hash: txHash,
      confirmations: 1,
    });

    if (receipt.status === 'reverted') {
      throw ApiError.internal('On-chain agent creation transaction reverted');
    }

    // Parse the AgentCreated event
    const events = parseEventLogs({
      abi: AgentRegistryABI,
      logs: receipt.logs,
      eventName: 'AgentCreated',
    });

    if (events.length === 0) {
      throw ApiError.internal('AgentCreated event not found in transaction receipt');
    }

    const event = events[0];
    const onChainFingerprint = event.args.fingerprint as `0x${string}`;
    const tbaAddress = event.args.tbaAddress as `0x${string}`;
    const tokenId = event.args.tokenId as bigint;
    const nftOwner = event.args.owner as `0x${string}`;

    logger.info(
      {
        fingerprint: onChainFingerprint,
        tbaAddress,
        nftOwner,
        tokenId: tokenId.toString(),
        txHash,
      },
      'Agent minted on-chain as soulbound NFT',
    );

    // Read the on-chain agent data to get createdAt timestamp
    const agentData = await publicClient.readContract({
      address: registryAddress,
      abi: AgentRegistryABI,
      functionName: 'getAgent',
      args: [onChainFingerprint],
    });
    const createdAt = Number((agentData as { createdAt: bigint }).createdAt);

    // Store in database (synced with on-chain state)
    await this.agentRepo.insert({
      fingerprint: onChainFingerprint,
      ownerDID,
      metadataURI,
      tbaAddress,
      tokenId: tokenId.toString(),
      soulHash,
      identityHash,
      modelConfig: modelConfigHash,
    });

    const agent: AgentDetails = {
      fingerprint: onChainFingerprint as Fingerprint,
      ownerDID,
      tbaAddress,
      tokenId,
      metadataURI,
      createdAt,
      state: 0,
      soulHash,
      identityHash,
      modelConfig: modelConfigHash,
      metadata,
    };

    logger.info({ fingerprint: onChainFingerprint, txHash }, 'Agent created on-chain');
    return agent;
  }

  private async createAgentOffChain(
    soulHash: `0x${string}`,
    identityHash: `0x${string}`,
    modelConfigHash: `0x${string}`,
    ownerDID: string,
    salt: `0x${string}`,
    metadataURI: string,
    metadata: AgentMetadata,
  ): Promise<AgentDetails> {
    const { keccak256, encodePacked } = await import('viem');
    const timestamp = BigInt(Math.floor(Date.now() / 1000));
    const fingerprint = keccak256(
      encodePacked(
        ['bytes32', 'bytes32', 'bytes32', 'string', 'uint256', 'bytes32'],
        [soulHash, identityHash, modelConfigHash, ownerDID, timestamp, salt],
      ),
    );

    const tokenId = BigInt(fingerprint).toString();
    const tbaAddress = `0x${'0'.repeat(40)}`;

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
      state: 0,
      soulHash,
      identityHash,
      modelConfig: modelConfigHash,
      metadata,
    };

    logger.info({ fingerprint }, 'Agent created (off-chain only)');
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
