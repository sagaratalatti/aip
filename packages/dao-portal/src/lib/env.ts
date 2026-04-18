function getEnv(key: string): `0x${string}` | undefined {
  const v = process.env[key];
  if (!v) {
    if (typeof window !== 'undefined') console.warn(`Missing env var: ${key}`);
    return undefined;
  }
  if (!/^0x[a-fA-F0-9]{40}$/.test(v)) {
    if (typeof window !== 'undefined') console.warn(`Invalid env var: ${key}=${v}`);
    return undefined;
  }
  return v as `0x${string}`;
}

export const GOVERNOR_ADDRESS = getEnv('NEXT_PUBLIC_DAO_GOVERNOR_ADDRESS');
export const COUNCIL_ADDRESS = getEnv('NEXT_PUBLIC_DAO_COUNCIL_ADDRESS');
export const TOKEN_ADDRESS = getEnv('NEXT_PUBLIC_DAO_TOKEN_ADDRESS');
export const TIMELOCK_ADDRESS = getEnv('NEXT_PUBLIC_DAO_TIMELOCK_ADDRESS');
