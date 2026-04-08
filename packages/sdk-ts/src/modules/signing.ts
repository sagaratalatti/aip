import type { Fingerprint, TxReceipt } from '@aip/shared';
import type { HttpTransport } from '../transport/HttpTransport.js';

export interface SignMessageParams {
  fingerprint: Fingerprint;
  message: string;
}

export interface SendTransactionParams {
  fingerprint: Fingerprint;
  to: `0x${string}`;
  value?: bigint;
  data?: `0x${string}`;
}

export class SigningModule {
  constructor(private http: HttpTransport) {}

  async signMessage(params: SignMessageParams): Promise<{ signature: `0x${string}` }> {
    return this.http.post(`/v1/agents/${params.fingerprint}/sign`, {
      message: params.message,
    });
  }

  async sendTransaction(params: SendTransactionParams): Promise<TxReceipt> {
    return this.http.post(`/v1/agents/${params.fingerprint}/sign`, {
      type: 'transaction',
      to: params.to,
      value: params.value?.toString() || '0',
      data: params.data || '0x',
    });
  }
}
