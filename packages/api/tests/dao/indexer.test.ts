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
