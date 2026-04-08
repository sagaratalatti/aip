import { logger } from '../utils/logger.js';

export interface IpfsUploadResult {
  cid: string;
  uri: string;
}

export class IpfsService {
  private apiKey: string;
  private secretKey: string;
  private gatewayUrl: string;

  constructor(apiKey?: string, secretKey?: string, gatewayUrl?: string) {
    this.apiKey = apiKey || '';
    this.secretKey = secretKey || '';
    this.gatewayUrl = gatewayUrl || 'https://gateway.pinata.cloud/ipfs';
  }

  async uploadJSON(data: Record<string, unknown>, name?: string): Promise<IpfsUploadResult> {
    if (!this.apiKey || !this.secretKey) {
      // Dev mode: return a mock CID
      const mockCid = `Qm${Buffer.from(JSON.stringify(data)).toString('hex').slice(0, 44)}`;
      logger.warn('IPFS not configured, returning mock CID');
      return { cid: mockCid, uri: `ipfs://${mockCid}` };
    }

    const response = await fetch('https://api.pinata.cloud/pinning/pinJSONToIPFS', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        pinata_api_key: this.apiKey,
        pinata_secret_api_key: this.secretKey,
      },
      body: JSON.stringify({
        pinataContent: data,
        pinataMetadata: { name: name || 'aip-agent-metadata' },
      }),
    });

    if (!response.ok) {
      throw new Error(`IPFS upload failed: ${response.statusText}`);
    }

    const result = (await response.json()) as { IpfsHash: string };
    return {
      cid: result.IpfsHash,
      uri: `ipfs://${result.IpfsHash}`,
    };
  }

  getGatewayUrl(cid: string): string {
    return `${this.gatewayUrl}/${cid}`;
  }
}
