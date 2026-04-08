import type { SupabaseClient } from '@supabase/supabase-js';
import type { CacheRepository } from '../repositories/CacheRepository.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('kyc-service');

export type KycLevel = 0 | 1 | 2 | 3;

export interface KycResult {
  fingerprint: string;
  level: KycLevel;
  status: 'none' | 'pending' | 'basic' | 'enhanced' | 'institutional';
  verifiedAt: string | null;
  expiresAt: string | null;
}

const LEVEL_LABELS: Record<KycLevel, string> = {
  0: 'none',
  1: 'basic',
  2: 'enhanced',
  3: 'institutional',
};

const KYC_CACHE_TTL = 300; // 5 minutes

/**
 * KYC (Know Your Agent) verification service.
 *
 * Levels:
 *   0 - No verification (default)
 *   1 - Basic: email verification + agent metadata review
 *   2 - Enhanced: owner identity verification + code audit
 *   3 - Institutional: full organizational vetting + on-site audit
 *
 * Each level maps to a KYC metric score in the reputation system:
 *   0 → 0, 1 → 333, 2 → 667, 3 → 1000
 */
export class KycService {
  constructor(
    private supabase: SupabaseClient,
    private cache: CacheRepository,
  ) {}

  async getKycStatus(fingerprint: string): Promise<KycResult> {
    const cacheKey = `kyc:${fingerprint}`;
    const cached = await this.cache.get<KycResult>(cacheKey);
    if (cached) return cached;

    const { data } = await this.supabase
      .from('agent_kyc')
      .select('*')
      .eq('fingerprint', fingerprint)
      .single();

    if (!data) {
      const result: KycResult = {
        fingerprint,
        level: 0,
        status: 'none',
        verifiedAt: null,
        expiresAt: null,
      };
      await this.cache.set(cacheKey, result, KYC_CACHE_TTL);
      return result;
    }

    const level = (data.kyc_level ?? 0) as KycLevel;
    const result: KycResult = {
      fingerprint,
      level,
      status: (LEVEL_LABELS[level] ?? 'none') as KycResult['status'],
      verifiedAt: data.verified_at,
      expiresAt: data.expires_at,
    };

    await this.cache.set(cacheKey, result, KYC_CACHE_TTL);
    return result;
  }

  async submitVerification(
    fingerprint: string,
    level: KycLevel,
    verificationData: Record<string, unknown>,
  ): Promise<KycResult> {
    logger.info('KYC submission for %s at level %d', fingerprint, level);

    const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(); // 1 year

    await this.supabase.from('agent_kyc').upsert(
      {
        fingerprint,
        kyc_level: level,
        verification_data: verificationData,
        verified_at: new Date().toISOString(),
        expires_at: expiresAt,
        status: 'verified',
      },
      { onConflict: 'fingerprint' },
    );

    // Update the KYC metric in reputation (metric ID 4 = kycLevel)
    const kycScore = Math.round((level / 3) * 1000);
    await this.supabase.from('agent_reputation').upsert(
      {
        fingerprint,
        kyc_level: kycScore,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'fingerprint' },
    );

    // Invalidate caches
    await this.cache.delete(`kyc:${fingerprint}`);
    await this.cache.delete(`reputation:${fingerprint}`);

    return this.getKycStatus(fingerprint);
  }

  async revokeVerification(fingerprint: string): Promise<void> {
    logger.info('KYC revocation for %s', fingerprint);

    await this.supabase
      .from('agent_kyc')
      .update({ kyc_level: 0, status: 'revoked' })
      .eq('fingerprint', fingerprint);

    // Zero out KYC metric
    await this.supabase.from('agent_reputation').upsert(
      {
        fingerprint,
        kyc_level: 0,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'fingerprint' },
    );

    await this.cache.delete(`kyc:${fingerprint}`);
    await this.cache.delete(`reputation:${fingerprint}`);
  }
}
