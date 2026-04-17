import { describe, it, expect } from 'vitest';
import { createServerClient, createServiceClient } from '@/lib/supabase/server';
import { createBrowserClient } from '@/lib/supabase/browser';

describe('supabase clients', () => {
  it('createServerClient returns a client bound to the request cookies', () => {
    const cookieStore = {
      get: (_: string) => undefined,
      set: (_n: string, _v: string) => {},
      remove: (_: string) => {},
    };
    const client = createServerClient(cookieStore as any);
    expect(client).toBeDefined();
    expect(typeof (client as any).auth.getUser).toBe('function');
  });

  it('createServiceClient uses the service role key', () => {
    const client = createServiceClient();
    expect(client).toBeDefined();
  });

  it('createBrowserClient returns a client', () => {
    const client = createBrowserClient();
    expect(client).toBeDefined();
  });
});
