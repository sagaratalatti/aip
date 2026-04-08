import { keccak256, toHex } from 'viem';
import type { ModelConfig } from '@aip/shared';

export function normalizeWhitespace(content: string): string {
  return content.replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim();
}

export function computeSoulHash(soulMd: string): `0x${string}` {
  return keccak256(toHex(normalizeWhitespace(soulMd)));
}

export function computeIdentityHash(identityMd: string): `0x${string}` {
  return keccak256(toHex(normalizeWhitespace(identityMd)));
}

export function computeModelConfigHash(config: ModelConfig): `0x${string}` {
  const sorted = JSON.stringify(config, Object.keys(config).sort());
  return keccak256(toHex(sorted));
}
