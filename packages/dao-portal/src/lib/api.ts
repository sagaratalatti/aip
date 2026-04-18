// packages/dao-portal/src/lib/api.ts
const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:3001';
export async function daoFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}/v1/dao${path}`);
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.json() as Promise<T>;
}
