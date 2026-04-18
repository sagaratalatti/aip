import { describe, it, expect, vi, beforeAll } from 'vitest';

// Stub env before dynamic import so the module reads the value
const LIFECYCLE = '0x1111111111111111111111111111111111111111';

describe('unsuspendTemplate.encode', () => {
  it('encodes AgentLifecycle.unsuspend with the given fingerprint', async () => {
    vi.stubEnv('NEXT_PUBLIC_AGENT_LIFECYCLE_ADDRESS', LIFECYCLE);
    // Dynamic import to ensure env is set when module initialises
    const { unsuspendTemplate } = await import('../../src/lib/templates/unsuspend');
    const out = unsuspendTemplate.encode({
      fingerprint: '0x' + 'a'.repeat(64),
      reason: 'justification text',
    });
    expect(out.targets).toEqual([LIFECYCLE]);
    expect(out.calldatas[0]).toMatch(/^0x[a-f0-9]+$/);
    expect(out.descriptionStub).toContain('Unsuspend agent');
  });
});
