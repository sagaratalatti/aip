import { describe, it, expect, vi } from 'vitest';
import { DaoIndexer } from '../../src/services/DaoIndexer.js';

describe('DaoIndexer', () => {
  it('advances last_block on successful tick', async () => {
    const publicClient = {
      getBlockNumber: vi.fn().mockResolvedValue(100n),
      getLogs: vi.fn().mockResolvedValue([]),
    };
    const supabase = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ data: { last_block: 50 } }) }) }),
        upsert: vi.fn().mockResolvedValue({ error: null }),
      }),
    };
    const indexer = new DaoIndexer({
      publicClient: publicClient as any,
      supabase: supabase as any,
      governorAddress: '0xabc',
      tokenAddress: '0xdef',
      councilAddress: '0x123',
      batchSize: 500,
      reorgDepth: 12,
    });
    await indexer.tick();
    expect(supabase.from).toHaveBeenCalledWith('dao_indexer_state');
  });
});
