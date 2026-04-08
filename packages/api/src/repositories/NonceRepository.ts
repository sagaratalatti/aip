import type Redis from 'ioredis';
import crypto from 'node:crypto';

const NONCE_PREFIX = 'siwa:nonce:';
const NONCE_TTL_SECONDS = 300; // 5 minutes

export class NonceRepository {
  constructor(private redis: Redis) {}

  async create(domain: string): Promise<string> {
    const nonce = crypto.randomUUID();
    await this.redis.setex(`${NONCE_PREFIX}${nonce}`, NONCE_TTL_SECONDS, domain);
    return nonce;
  }

  async consume(nonce: string): Promise<string | null> {
    const key = `${NONCE_PREFIX}${nonce}`;
    const domain = await this.redis.get(key);
    if (!domain) return null;
    await this.redis.del(key);
    return domain;
  }
}
