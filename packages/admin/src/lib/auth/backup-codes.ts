import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export function generateBackupCodes(count = 8, length = 8): string[] {
  const codes = new Set<string>();
  while (codes.size < count) {
    const bytes = randomBytes(length);
    let s = '';
    for (let i = 0; i < length; i++) s += ALPHABET[bytes[i] % ALPHABET.length];
    codes.add(s);
  }
  return [...codes];
}

export async function hashBackupCode(code: string): Promise<string> {
  return bcrypt.hash(code, 10);
}

export async function matchBackupCode(code: string, hash: string): Promise<boolean> {
  return bcrypt.compare(code, hash);
}
