import { createServerClient as createSSRClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

type CookieStore = {
  get: (name: string) => { value: string } | undefined | string;
  set: (name: string, value: string, options?: Record<string, unknown>) => void;
  remove: (name: string, options?: Record<string, unknown>) => void;
};

export function createServerClient(cookieStore: CookieStore) {
  return createSSRClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          const v = cookieStore.get(name);
          if (!v) return undefined;
          return typeof v === 'string' ? v : v.value;
        },
        set(name: string, value: string, options?: Record<string, unknown>) {
          cookieStore.set(name, value, options);
        },
        remove(name: string, options?: Record<string, unknown>) {
          cookieStore.remove(name, options);
        },
      },
    },
  );
}

export function createServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
