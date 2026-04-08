export type Fingerprint = `0x${string}`;
export type Address = `0x${string}`;
export type DID = string;
export type Hex = `0x${string}`;
export type TransactionHash = `0x${string}`;

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
}

export interface TxReceipt {
  hash: TransactionHash;
  blockNumber: number;
  status: 'success' | 'reverted';
  gasUsed: bigint;
}
