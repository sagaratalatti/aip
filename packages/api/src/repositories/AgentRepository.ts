import type { SupabaseClient } from '@supabase/supabase-js';
import type { PaginatedResult } from '@aip/shared';

export interface AgentRow {
  fingerprint: string;
  owner_did: string;
  metadata_uri: string | null;
  tba_address: string | null;
  token_id: string | null;
  state: number;
  reputation_score: number;
  soul_hash: string | null;
  identity_hash: string | null;
  model_config: string | null;
  created_at: string;
  updated_at: string;
}

export class AgentRepository {
  constructor(private supabase: SupabaseClient) {}

  async insert(data: {
    fingerprint: string;
    ownerDID: string;
    metadataURI: string;
    tbaAddress: string;
    tokenId: string;
    soulHash: string;
    identityHash: string;
    modelConfig: string;
  }): Promise<void> {
    const { error } = await this.supabase.from('agents').insert({
      fingerprint: data.fingerprint,
      owner_did: data.ownerDID,
      metadata_uri: data.metadataURI,
      tba_address: data.tbaAddress,
      token_id: data.tokenId,
      soul_hash: data.soulHash,
      identity_hash: data.identityHash,
      model_config: data.modelConfig,
      state: 0,
      reputation_score: 0,
    });
    if (error) throw error;
  }

  async findByFingerprint(fingerprint: string): Promise<AgentRow | null> {
    const { data, error } = await this.supabase
      .from('agents')
      .select('*')
      .eq('fingerprint', fingerprint)
      .single();

    if (error?.code === 'PGRST116') return null;
    if (error) throw error;
    return data;
  }

  async findByOwnerDID(
    ownerDID: string,
    offset = 0,
    limit = 20,
  ): Promise<PaginatedResult<AgentRow>> {
    const { data, error, count } = await this.supabase
      .from('agents')
      .select('*', { count: 'exact' })
      .eq('owner_did', ownerDID)
      .range(offset, offset + limit - 1)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return {
      items: data || [],
      total: count || 0,
      offset,
      limit,
      hasMore: (count || 0) > offset + limit,
    };
  }

  async updateMetadataURI(fingerprint: string, metadataURI: string): Promise<void> {
    const { error } = await this.supabase
      .from('agents')
      .update({ metadata_uri: metadataURI, updated_at: new Date().toISOString() })
      .eq('fingerprint', fingerprint);
    if (error) throw error;
  }

  async updateState(fingerprint: string, state: number): Promise<void> {
    const { error } = await this.supabase
      .from('agents')
      .update({ state, updated_at: new Date().toISOString() })
      .eq('fingerprint', fingerprint);
    if (error) throw error;
  }

  async updateReputationScore(fingerprint: string, score: number): Promise<void> {
    const { error } = await this.supabase
      .from('agents')
      .update({ reputation_score: score, updated_at: new Date().toISOString() })
      .eq('fingerprint', fingerprint);
    if (error) throw error;
  }

  async updateKYCScore(fingerprint: string, kycScore: number, kycLevel: number): Promise<void> {
    const { error } = await this.supabase
      .from('agents')
      .update({ kyc_score: kycScore, kyc_level: kycLevel, updated_at: new Date().toISOString() })
      .eq('fingerprint', fingerprint);
    if (error) throw error;
  }
}
