import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getProtocolStats } from '@/lib/chain/stats';
import { listAgents, getAgentByDid } from '@/lib/chain/agents';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as any;
});

describe('chain.stats.getProtocolStats', () => {
  it('returns normalized stats from /v1/agents/stats', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        totalAgents: 42,
        kycApproved: 30,
        kycRejected: 5,
        kycPending: 7,
        endorsements: 123,
        feesCollectedWei: '1000000000000000000',
      }),
    });
    const stats = await getProtocolStats();
    expect(stats.totalAgents).toBe(42);
    expect(stats.kyc.approved).toBe(30);
    expect(stats.endorsements).toBe(123);
    expect(stats.feesCollectedWei).toBe('1000000000000000000');
  });

  it('throws on non-ok response', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, text: async () => 'err' });
    await expect(getProtocolStats()).rejects.toThrow();
  });
});

describe('chain.agents.listAgents', () => {
  it('returns paginated rows', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        rows: [{ did: 'did:aip:1', owner: '0xabc', kycScore: 80, reputation: 500, status: 'active', registeredAt: '2026-04-01T00:00:00Z' }],
        total: 1,
      }),
    });
    const result = await listAgents({ page: 1, pageSize: 25 });
    expect(result.rows).toHaveLength(1);
    expect(result.total).toBe(1);
  });
});

describe('chain.agents.getAgentByDid', () => {
  it('returns a single agent', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ did: 'did:aip:1', owner: '0xabc', kycScore: 80, reputation: 500, status: 'active', registeredAt: '2026-04-01T00:00:00Z' }),
    });
    const agent = await getAgentByDid('did:aip:1');
    expect(agent?.did).toBe('did:aip:1');
  });

  it('returns null for 404', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 404, text: async () => 'not found' });
    const agent = await getAgentByDid('did:aip:missing');
    expect(agent).toBeNull();
  });
});
