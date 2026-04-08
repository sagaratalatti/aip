import { keccak256, toHex } from 'viem';
import type { ModelConfig } from '@aip/shared';

export class FingerprintService {
  computeSoulHash(soulMd: string): `0x${string}` {
    const normalized = this.normalizeWhitespace(soulMd);
    return keccak256(toHex(normalized));
  }

  computeIdentityHash(identityMd: string): `0x${string}` {
    const normalized = this.normalizeWhitespace(identityMd);
    return keccak256(toHex(normalized));
  }

  computeModelConfigHash(config: ModelConfig): `0x${string}` {
    const sorted = JSON.stringify(config, Object.keys(config).sort());
    return keccak256(toHex(sorted));
  }

  generateSalt(): `0x${string}` {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    return toHex(bytes);
  }

  private normalizeWhitespace(content: string): string {
    return content.replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim();
  }
}
