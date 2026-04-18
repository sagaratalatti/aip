import type { PublicClient, Address, Log } from 'viem';
import { decodeEventLog } from 'viem';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AIPGovernorABI, DisputeCouncilABI, AIPTokenABI } from '@aip/shared';
import { detectTemplate, type KnownAddresses } from './templateDetection.js';

export type DaoIndexerStream = 'governor' | 'council' | 'token';

export interface DaoIndexerOpts {
  publicClient: PublicClient;
  supabase: SupabaseClient;
  governorAddress: Address;
  tokenAddress: Address;
  councilAddress: Address;
  knownAddresses: KnownAddresses;
  batchSize: number;
  reorgDepth: number;
}

export class DaoIndexer {
  private running = false;
  constructor(private opts: DaoIndexerOpts) {}

  async start(intervalMs: number): Promise<void> {
    if (this.running) return;
    this.running = true;
    const loop = async () => {
      if (!this.running) return;
      try { await this.tick(); } catch (e) { console.error('[dao-indexer] tick failed', e); }
      setTimeout(loop, intervalMs);
    };
    void loop();
  }

  stop(): void { this.running = false; }

  async tick(): Promise<void> {
    const head = await this.opts.publicClient.getBlockNumber();
    for (const stream of ['governor', 'council', 'token'] as const) {
      await this.indexStream(stream, head);
    }
  }

  private async indexStream(stream: DaoIndexerStream, head: bigint): Promise<void> {
    const { data, error: selectError } = await this.opts.supabase
      .from('dao_indexer_state')
      .select('last_block')
      .eq('stream', stream)
      .single();
    if (selectError) {
      throw new Error(`[dao-indexer] select failed for stream ${stream}: ${selectError.message}`);
    }
    const last = BigInt(data?.last_block ?? 0);
    const reorgSafe = head > BigInt(this.opts.reorgDepth)
      ? head - BigInt(this.opts.reorgDepth)
      : 0n;
    const fromBlock = reorgSafe > last ? last + 1n : reorgSafe;
    const toBlock = fromBlock + BigInt(this.opts.batchSize) > head ? head : fromBlock + BigInt(this.opts.batchSize);
    if (toBlock < fromBlock) return;
    const address = this.addressFor(stream);
    const logs = await this.opts.publicClient.getLogs({ address, fromBlock, toBlock });
    await this.processLogs(stream, logs);
    const { error: upsertError } = await this.opts.supabase.from('dao_indexer_state').upsert({
      stream,
      last_block: Number(toBlock),
      updated_at: new Date().toISOString(),
    });
    if (upsertError) {
      throw new Error(`[dao-indexer] upsert failed for stream ${stream}: ${upsertError.message}`);
    }
  }

  private addressFor(stream: DaoIndexerStream): Address {
    if (stream === 'governor') return this.opts.governorAddress;
    if (stream === 'council') return this.opts.councilAddress;
    return this.opts.tokenAddress;
  }

  private async processLogs(stream: DaoIndexerStream, logs: Log[]): Promise<void> {
    const blockCache = new Map<bigint, Awaited<ReturnType<typeof this.opts.publicClient.getBlock>>>();
    for (const log of logs) {
      if (stream === 'governor') {
        let decoded: any;
        try {
          decoded = decodeEventLog({ abi: AIPGovernorABI, data: log.data, topics: log.topics });
        } catch {
          continue;
        }
        await this.handleGovernorDecoded(decoded, log);
      } else if (stream === 'council') {
        let decoded: any;
        try {
          decoded = decodeEventLog({ abi: DisputeCouncilABI, data: log.data, topics: log.topics });
        } catch {
          continue;
        }
        const bn = log.blockNumber!;
        let block = blockCache.get(bn);
        if (!block) {
          block = await this.opts.publicClient.getBlock({ blockNumber: bn });
          blockCache.set(bn, block);
        }
        await this.handleCouncilDecoded(decoded, block);
      } else {
        let decoded: any;
        try {
          decoded = decodeEventLog({ abi: AIPTokenABI, data: log.data, topics: log.topics });
        } catch {
          continue;
        }
        await this.handleTokenDecoded(decoded, log);
      }
    }
  }

  private async handleGovernorDecoded(decoded: any, log: Log): Promise<void> {
    switch (decoded.eventName) {
      case 'ProposalCreated': {
        const a = decoded.args as any;
        const det = detectTemplate({
          targets: a.targets as Address[],
          calldatas: a.calldatas,
          knownAddresses: this.opts.knownAddresses,
        });
        const { error } = await this.opts.supabase.from('dao_proposals').upsert({
          id: a.proposalId.toString(),
          proposer: a.proposer,
          description: a.description,
          targets: a.targets,
          values_wei: (a.values as bigint[]).map((v) => v.toString()),
          calldatas: a.calldatas,
          vote_start: Number(a.voteStart),
          vote_end: Number(a.voteEnd),
          template: det.template,
          template_data: det.data,
          tx_hash: log.transactionHash,
          block_number: Number(log.blockNumber),
        }, { onConflict: 'id' });
        if (error) throw new Error(`[dao-indexer] upsert dao_proposals (ProposalCreated) failed: ${error.message}`);
        break;
      }
      case 'VoteCast': {
        const a = decoded.args as any;
        const { error } = await this.opts.supabase.from('dao_votes').upsert({
          proposal_id: a.proposalId.toString(),
          voter: a.voter,
          support: Number(a.support),
          weight: a.weight.toString(),
          reason: a.reason ?? null,
          tx_hash: log.transactionHash,
          block_number: Number(log.blockNumber),
        }, { onConflict: 'proposal_id,voter' });
        if (error) throw new Error(`[dao-indexer] upsert dao_votes failed: ${error.message}`);
        break;
      }
      case 'ProposalQueued': {
        const a = decoded.args as any;
        const { error } = await this.opts.supabase.from('dao_proposals')
          .update({ eta: Number(a.etaSeconds), state_cache: 5 })
          .eq('id', a.proposalId.toString());
        if (error) throw new Error(`[dao-indexer] update dao_proposals (queued) failed: ${error.message}`);
        break;
      }
      case 'ProposalExecuted': {
        const a = decoded.args as any;
        const { error } = await this.opts.supabase.from('dao_proposals')
          .update({ state_cache: 7 })
          .eq('id', a.proposalId.toString());
        if (error) throw new Error(`[dao-indexer] update dao_proposals (executed) failed: ${error.message}`);
        break;
      }
      case 'ProposalCanceled': {
        const a = decoded.args as any;
        const { error } = await this.opts.supabase.from('dao_proposals')
          .update({ state_cache: 2 })
          .eq('id', a.proposalId.toString());
        if (error) throw new Error(`[dao-indexer] update dao_proposals (canceled) failed: ${error.message}`);
        break;
      }
    }
  }

  private async handleCouncilDecoded(d: any, block: { timestamp: bigint }): Promise<void> {
    const ts = new Date(Number(block.timestamp) * 1000).toISOString();
    switch (d.eventName) {
      case 'DisputeOpened': {
        const { error } = await this.opts.supabase.from('council_disputes').upsert({
          id: Number(d.args.disputeId),
          subject: d.args.subject,
          dispute_type: Number(d.args.disputeType),
          opener: d.args.opener,
          opened_at: ts,
        }, { onConflict: 'id' });
        if (error) throw new Error(`[dao-indexer] upsert council_disputes (DisputeOpened) failed: ${error.message}`);
        break;
      }
      case 'CouncilVoteCast': {
        const { error } = await this.opts.supabase.from('council_dispute_votes').upsert({
          dispute_id: Number(d.args.disputeId),
          voter: d.args.member,
          support: d.args.support,
          voted_at: ts,
        }, { onConflict: 'dispute_id,voter' });
        if (error) throw new Error(`[dao-indexer] upsert council_dispute_votes failed: ${error.message}`);
        break;
      }
      case 'CouncilDisputeResolved': {
        const outcome = d.args.approved ? 1 : 2; // DisputeStatus: Approved=1, Rejected=2
        const { error } = await this.opts.supabase.from('council_disputes')
          .update({ outcome, resolved_at: ts })
          .eq('id', Number(d.args.disputeId));
        if (error) throw new Error(`[dao-indexer] update council_disputes (resolved) failed: ${error.message}`);
        break;
      }
      case 'CouncilMemberElected': {
        const { error } = await this.opts.supabase.from('council_members').upsert({
          address: d.args.member,
          agent_fingerprint: d.args.agentFingerprint,
          elected_at: ts,
          removed_at: null,
        }, { onConflict: 'address' });
        if (error) throw new Error(`[dao-indexer] upsert council_members (elected) failed: ${error.message}`);
        break;
      }
      case 'CouncilMemberRemoved': {
        const { error } = await this.opts.supabase.from('council_members')
          .update({ removed_at: ts, removal_reason: d.args.reason })
          .eq('address', d.args.member);
        if (error) throw new Error(`[dao-indexer] update council_members (removed) failed: ${error.message}`);
        break;
      }
      case 'EmergencyRatified':
      case 'EmergencyReverted': {
        const { error } = await this.opts.supabase.from('council_disputes')
          .update({ is_emergency: d.eventName === 'EmergencyRatified' })
          .eq('id', Number(d.args.disputeId));
        if (error) throw new Error(`[dao-indexer] update council_disputes (emergency) failed: ${error.message}`);
        break;
      }
      // DisputeAppealed, EmergencySuspension, DisputeBondRefunded, DisputeBondForfeited:
      // not handled yet — out of scope for Task 6
    }
  }

  private async handleTokenDecoded(d: any, log: Log): Promise<void> {
    if (d.eventName !== 'DelegateChanged') return;
    const { error } = await this.opts.supabase.from('dao_delegations').upsert({
      delegator: d.args.delegator,
      delegate: d.args.toDelegate,
      block_number: Number(log.blockNumber),
    }, { onConflict: 'delegator' });
    if (error) throw new Error(`[dao-indexer] upsert dao_delegations failed: ${error.message}`);
  }
}
