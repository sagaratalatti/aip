import type { SIWAChallenge, SIWAVerification } from '@aip/shared';
import type { HttpTransport } from '../transport/HttpTransport.js';

export interface AuthenticateParams {
  domain: string;
  agentDID: string;
  capabilities: string[];
}

export interface AuthSession {
  sessionId: string;
  agentDID: string;
  capabilities: string[];
  expiresAt: string;
}

export class AuthModule {
  constructor(private http: HttpTransport) {}

  async getChallenge(params: AuthenticateParams): Promise<{ challenge: SIWAChallenge; message: string }> {
    return this.http.post('/v1/auth/siwa/challenge', params);
  }

  async verify(
    message: string,
    signature: `0x${string}`,
    nonce: string,
  ): Promise<SIWAVerification> {
    return this.http.post('/v1/auth/siwa/verify', { message, signature, nonce });
  }

  async authenticate(
    params: AuthenticateParams,
    signer: (message: string) => Promise<`0x${string}`>,
  ): Promise<AuthSession> {
    const { challenge, message } = await this.getChallenge(params);
    const signature = await signer(message);
    const verification = await this.verify(message, signature, challenge.nonce);

    if (!verification.valid) {
      throw new Error('SIWA authentication failed');
    }

    return {
      sessionId: (verification as unknown as Record<string, unknown>).sessionId as string || '',
      agentDID: verification.agentDID,
      capabilities: verification.capabilities,
      expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
    };
  }
}
