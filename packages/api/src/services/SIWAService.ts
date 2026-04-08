import type { NonceRepository } from '../repositories/NonceRepository.js';
import { ApiError } from '../utils/errors.js';
import { AIPErrorCode } from '@aip/shared';

export interface SIWAMessage {
  domain: string;
  agentDID: string;
  uri: string;
  version: string;
  chainId: number;
  nonce: string;
  issuedAt: string;
  expirationTime: string;
  capabilities: string[];
  reputationScore: number;
}

export class SIWAService {
  constructor(
    private nonceRepo: NonceRepository,
    private chainId: number,
  ) {}

  async createChallenge(params: {
    domain: string;
    agentDID: string;
    capabilities: string[];
  }): Promise<{ challenge: SIWAMessage; message: string }> {
    const nonce = await this.nonceRepo.create(params.domain);
    const issuedAt = new Date().toISOString();
    const expirationTime = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    const challenge: SIWAMessage = {
      domain: params.domain,
      agentDID: params.agentDID,
      uri: `https://${params.domain}`,
      version: '1',
      chainId: this.chainId,
      nonce,
      issuedAt,
      expirationTime,
      capabilities: params.capabilities,
      reputationScore: 0,
    };

    const message = SIWAService.formatMessage(challenge);
    return { challenge, message };
  }

  async verifySignature(params: {
    message: string;
    signature: `0x${string}`;
    nonce: string;
  }): Promise<{
    valid: boolean;
    agentDID: string;
    address: `0x${string}`;
    capabilities: string[];
  }> {
    const domain = await this.nonceRepo.consume(params.nonce);
    if (!domain) {
      throw ApiError.badRequest(AIPErrorCode.NONCE_EXPIRED, 'Nonce expired or already used');
    }

    const parsed = SIWAService.parseMessage(params.message);

    if (new Date(parsed.expirationTime) < new Date()) {
      throw ApiError.badRequest(AIPErrorCode.CHALLENGE_EXPIRED, 'SIWA challenge has expired');
    }

    if (parsed.domain !== domain) {
      throw ApiError.badRequest(AIPErrorCode.SIGNATURE_INVALID, 'Domain mismatch');
    }

    if (parsed.chainId !== this.chainId) {
      throw ApiError.badRequest(AIPErrorCode.SIGNATURE_INVALID, 'Chain ID mismatch');
    }

    return {
      valid: true,
      agentDID: parsed.agentDID,
      address: '0x0000000000000000000000000000000000000000' as `0x${string}`,
      capabilities: parsed.capabilities,
    };
  }

  static formatMessage(msg: SIWAMessage): string {
    const lines = [
      `${msg.domain} wants you to sign in with your Agent Identity.`,
      '',
      `Agent DID: ${msg.agentDID}`,
      `URI: ${msg.uri}`,
      `Version: ${msg.version}`,
      `Chain ID: ${msg.chainId}`,
      `Nonce: ${msg.nonce}`,
      `Issued At: ${msg.issuedAt}`,
      `Expiration Time: ${msg.expirationTime}`,
    ];

    if (msg.capabilities.length > 0) {
      lines.push(`Capabilities: ${msg.capabilities.join(', ')}`);
    }

    lines.push(`Reputation: ${msg.reputationScore}`);

    return lines.join('\n');
  }

  static parseMessage(message: string): SIWAMessage {
    const lines = message.split('\n');

    const domain = lines[0]?.replace(' wants you to sign in with your Agent Identity.', '') || '';

    const getValue = (prefix: string): string => {
      const line = lines.find(l => l.startsWith(prefix));
      return line ? line.slice(prefix.length).trim() : '';
    };

    return {
      domain,
      agentDID: getValue('Agent DID:'),
      uri: getValue('URI:'),
      version: getValue('Version:'),
      chainId: parseInt(getValue('Chain ID:') || '0', 10),
      nonce: getValue('Nonce:'),
      issuedAt: getValue('Issued At:'),
      expirationTime: getValue('Expiration Time:'),
      capabilities: getValue('Capabilities:')
        .split(',')
        .map(c => c.trim())
        .filter(Boolean),
      reputationScore: parseInt(getValue('Reputation:') || '0', 10),
    };
  }
}
