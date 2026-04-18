const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:3001';

export class DaoApiError extends Error {
  constructor(public status: number, public path: string) {
    super(`dao api ${status}`);
    this.name = 'DaoApiError';
  }
}

export async function daoFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}/v1/dao${path}`, init);
  if (!res.ok) throw new DaoApiError(res.status, path);
  return res.json() as Promise<T>;
}
