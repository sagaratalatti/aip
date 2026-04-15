import type { PublicClient, WalletClient } from 'viem';
import type { AgentRepository } from '../repositories/AgentRepository.js';
import { AgentKYCABI } from '../contracts/AgentKYCABI.js';
import { ApiError } from '../utils/errors.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('onchain-kyc-service');

export interface KYCVerificationResult {
  fingerprint: string;
  verificationType: number;
  kycScore: number;
  kycLevel: number;
  txHash?: string;
}

export interface KYCDataResponse {
  fingerprint: string;
  emailVerified: boolean;
  googleVerified: boolean;
  xVerified: boolean;
  instagramVerified: boolean;
  coinbaseVerified: boolean;
  stakedAmount: string;
  slashed: boolean;
  kycScore: number;
  kycLevel: number;
}

export class OnChainKYCService {
  constructor(
    private agentRepo: AgentRepository,
    private publicClient?: PublicClient,
    private walletClient?: WalletClient,
    private kycContractAddress?: `0x${string}`,
  ) {}

  async submitVerification(
    fingerprint: `0x${string}`,
    verificationType: number,
    proofHash: `0x${string}`,
  ): Promise<KYCVerificationResult> {
    if (!this.walletClient || !this.publicClient || !this.kycContractAddress) {
      throw ApiError.internal('On-chain KYC not configured');
    }

    logger.info({ fingerprint, verificationType }, 'Submitting KYC verification on-chain');

    const txHash = await this.walletClient.writeContract({
      address: this.kycContractAddress,
      abi: AgentKYCABI,
      functionName: 'submitVerification',
      args: [fingerprint, verificationType, proofHash],
      chain: this.walletClient.chain,
      account: this.walletClient.account!,
    });

    await this.publicClient.waitForTransactionReceipt({ hash: txHash, confirmations: 1 });

    // Read updated score
    const score = await this.publicClient.readContract({
      address: this.kycContractAddress,
      abi: AgentKYCABI,
      functionName: 'getScore',
      args: [fingerprint],
    });

    const level = await this.publicClient.readContract({
      address: this.kycContractAddress,
      abi: AgentKYCABI,
      functionName: 'getLevel',
      args: [fingerprint],
    });

    // Update DB
    await this.agentRepo.updateKYCScore(fingerprint, Number(score), Number(level));

    logger.info({ fingerprint, score: Number(score), level: Number(level), txHash }, 'KYC verification submitted');

    return {
      fingerprint,
      verificationType,
      kycScore: Number(score),
      kycLevel: Number(level),
      txHash,
    };
  }

  async getKYCData(fingerprint: `0x${string}`): Promise<KYCDataResponse> {
    if (!this.publicClient || !this.kycContractAddress) {
      throw ApiError.internal('On-chain KYC not configured');
    }

    const data = await this.publicClient.readContract({
      address: this.kycContractAddress,
      abi: AgentKYCABI,
      functionName: 'getKYC',
      args: [fingerprint],
    }) as any;

    return {
      fingerprint,
      emailVerified: data.emailVerified,
      googleVerified: data.googleVerified,
      xVerified: data.xVerified,
      instagramVerified: data.instagramVerified,
      coinbaseVerified: data.coinbaseVerified,
      stakedAmount: data.stakedAmount.toString(),
      slashed: data.slashed,
      kycScore: Number(data.kycScore),
      kycLevel: Number(data.kycLevel),
    };
  }
}
