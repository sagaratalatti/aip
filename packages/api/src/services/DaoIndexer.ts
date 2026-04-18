import type { PublicClient, Address, Log } from 'viem';
import type { SupabaseClient } from '@supabase/supabase-js';

export type DaoIndexerStream = 'governor' | 'council' | 'token';

export interface DaoIndexerOpts {
  publicClient: PublicClient;
  supabase: SupabaseClient;
  governorAddress: Address;
  tokenAddress: Address;
  councilAddress: Address;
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
    const { data } = await this.opts.supabase
      .from('dao_indexer_state')
      .select('last_block')
      .eq('stream', stream)
      .single();
    const last = BigInt(data?.last_block ?? 0);
    const reorgFrom = head - BigInt(this.opts.reorgDepth) > last ? last + 1n : head - BigInt(this.opts.reorgDepth);
    const fromBlock = reorgFrom;
    const toBlock = fromBlock + BigInt(this.opts.batchSize) > head ? head : fromBlock + BigInt(this.opts.batchSize);
    if (toBlock < fromBlock) return;
    const address = this.addressFor(stream);
    const logs = await this.opts.publicClient.getLogs({ address, fromBlock, toBlock });
    await this.processLogs(stream, logs);
    await this.opts.supabase.from('dao_indexer_state').upsert({
      stream,
      last_block: Number(toBlock),
      updated_at: new Date().toISOString(),
    });
  }

  private addressFor(stream: DaoIndexerStream): Address {
    if (stream === 'governor') return this.opts.governorAddress;
    if (stream === 'council') return this.opts.councilAddress;
    return this.opts.tokenAddress;
  }

  private async processLogs(_stream: DaoIndexerStream, _logs: Log[]): Promise<void> {
    // Per-stream handlers added in Tasks 5–6.
  }
}
