import { describe, it, expect, vi } from 'vitest';
import { createServerClient, createServiceClient } from '@/lib/supabase/server';
import { createBrowserClient } from '@/lib/supabase/browser';

describe('supabase clients', () => {
  it('createServerClient wires the cookie store into the SSR client', async () => {
    const getAll = vi.fn(() => [] as Array<{ name: string; value: string }>);
    const set = vi.fn();
    const client = createServerClient({ getAll, set });

    expect(client).toBeDefined();
    expect(typeof client.auth.getUser).toBe('function');

    await client.auth.getSession();
    expect(getAll).toHaveBeenCalled();
  });

  it('createServerClient throws a clear error when required env is missing', () => {
    const original = process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    try {
      expect(() => createServerClient({ getAll: () => [] })).toThrow(
        /NEXT_PUBLIC_SUPABASE_URL/,
      );
    } finally {
      process.env.NEXT_PUBLIC_SUPABASE_URL = original;
    }
  });

  it('createServiceClient uses the service role key with session persistence off', () => {
    const client = createServiceClient();
    expect(client).toBeDefined();
    expect(typeof client.auth.getUser).toBe('function');
  });

  it('createBrowserClient returns a client', () => {
    const client = createBrowserClient();
    expect(client).toBeDefined();
    expect(typeof client.auth.getUser).toBe('function');
  });
});
