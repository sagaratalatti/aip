import type Redis from 'ioredis';
import crypto from 'node:crypto';

const SESSION_PREFIX = 'siwa:session:';
const SESSION_TTL = 3600;

export interface Session {
  id: string;
  agentDID: string;
  fingerprint: string;
  capabilities: string[];
  address: string;
  createdAt: string;
  expiresAt: string;
}

export class SessionRepository {
  constructor(private redis: Redis) {}

  async create(data: Omit<Session, 'id' | 'createdAt' | 'expiresAt'>): Promise<Session> {
    const session: Session = {
      ...data,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + SESSION_TTL * 1000).toISOString(),
    };
    await this.redis.setex(
      `${SESSION_PREFIX}${session.id}`,
      SESSION_TTL,
      JSON.stringify(session),
    );
    return session;
  }

  async get(sessionId: string): Promise<Session | null> {
    const data = await this.redis.get(`${SESSION_PREFIX}${sessionId}`);
    if (!data) return null;
    return JSON.parse(data) as Session;
  }

  async revoke(sessionId: string): Promise<void> {
    await this.redis.del(`${SESSION_PREFIX}${sessionId}`);
  }
}
