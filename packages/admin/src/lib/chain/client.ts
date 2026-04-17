const API_BASE = process.env.AIP_API_URL || 'http://localhost:3001';

export async function chainFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { cache: 'no-store' });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`chainFetch ${path} failed: ${res.status} ${body}`);
  }
  return (await res.json()) as T;
}

export async function chainFetchMaybe<T>(path: string): Promise<T | null> {
  const res = await fetch(`${API_BASE}${path}`, { cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`chainFetch ${path} failed: ${res.status} ${body}`);
  }
  return (await res.json()) as T;
}
