import { AIPErrorCode, AIPError } from '@aip/shared';
import { NetworkError } from '../errors/index.js';

export interface HttpTransportConfig {
  baseUrl: string;
  apiKey: string;
  timeout?: number;
}

export class HttpTransport {
  private baseUrl: string;
  private apiKey: string;
  private timeout: number;

  constructor(config: HttpTransportConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.apiKey = config.apiKey;
    this.timeout = config.timeout || 30000;
  }

  async get<T>(path: string, params?: Record<string, string>): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);
    if (params) {
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    }
    return this.request<T>(url.toString(), { method: 'GET' });
  }

  async post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  private async request<T>(url: string, init: RequestInit): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        ...init,
        headers: {
          ...init.headers,
          'X-API-Key': this.apiKey,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        const errorData = errorBody as { error?: { code?: string; message?: string } };
        throw new AIPError(
          (errorData.error?.code as AIPErrorCode) || AIPErrorCode.INTERNAL_ERROR,
          errorData.error?.message || `HTTP ${response.status}`,
        );
      }

      return (await response.json()) as T;
    } catch (err) {
      if (err instanceof AIPError) throw err;
      throw new NetworkError(`Request failed: ${url}`, err);
    } finally {
      clearTimeout(timer);
    }
  }
}
