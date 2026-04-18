import { describe, it, expect, vi } from 'vitest';
import { DaoIndexer } from '../../src/services/DaoIndexer.js';

describe('DaoIndexer', () => {
  it('advances last_block on successful tick', async () => {
    const publicClient = {
      getBlockNumber: vi.fn().mockResolvedValue(100n),
      getLogs: vi.fn().mockResolvedValue([]),
    };
    const upsertMock = vi.fn().mockResolvedValue({ error: null });
    const selectChain = {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({ data: { last_block: 50 }, error: null }),
        }),
      }),
      upsert: upsertMock,
    };
    const supabase = {
      from: vi.fn().mockReturnValue(selectChain),
    };
    const indexer = new DaoIndexer({
      publicClient: publicClient as any,
      supabase: supabase as any,
      governorAddress: '0xabc',
      tokenAddress: '0xdef',
      councilAddress: '0x123',
      knownAddresses: {},
      batchSize: 500,
      reorgDepth: 12,
    });
    await indexer.tick();
    // One tick touches all three streams.
    expect(supabase.from).toHaveBeenCalledWith('dao_indexer_state');
    expect(upsertMock).toHaveBeenCalledTimes(3);
    // head=100, last=50, batchSize=500, reorgDepth=12 → toBlock = 100 (capped at head)
    expect(upsertMock).toHaveBeenCalledWith(
      expect.objectContaining({ stream: 'governor', last_block: 100 })
    );
    expect(upsertMock).toHaveBeenCalledWith(
      expect.objectContaining({ stream: 'council', last_block: 100 })
    );
    expect(upsertMock).toHaveBeenCalledWith(
      expect.objectContaining({ stream: 'token', last_block: 100 })
    );
  });
});

describe('DaoIndexer council events', () => {
  it('upserts a council_disputes row on DisputeOpened', async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const supabase = { from: vi.fn().mockReturnValue({ upsert }) };
    const decoded = {
      eventName: 'DisputeOpened',
      args: {
        disputeId: 1n,
        opener: '0xdef',
        subject: '0xabc',
        disputeType: 0,
        bond: 10000n,
      },
    };
    const indexer = new (await import('../../src/services/DaoIndexer.js')).DaoIndexer({
      publicClient: {} as any,
      supabase: supabase as any,
      governorAddress: '0x1',
      tokenAddress: '0x2',
      councilAddress: '0x3',
      knownAddresses: {},
      batchSize: 500,
      reorgDepth: 12,
    });
    await (indexer as any).handleCouncilDecoded(decoded, { timestamp: 1000n });
    expect(supabase.from).toHaveBeenCalledWith('council_disputes');
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 1,
        subject: '0xabc',
        dispute_type: 0,
        opener: '0xdef',
        opened_at: new Date(1000 * 1000).toISOString(),
      }),
      { onConflict: 'id' }
    );
  });
});
