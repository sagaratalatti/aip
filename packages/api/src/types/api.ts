import { Type, Static } from '@sinclair/typebox';

// Request schemas
export const CreateAgentBody = Type.Object({
  soulMd: Type.String({ minLength: 1 }),
  identityMd: Type.String({ minLength: 1 }),
  modelConfig: Type.Object({
    modelName: Type.String(),
    modelVersion: Type.String(),
    provider: Type.String(),
    capabilities: Type.Array(Type.String()),
    parameters: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  }),
  ownerDID: Type.String({ minLength: 8, pattern: '^did:' }),
  ownerAddress: Type.Optional(Type.String({ pattern: '^0x[a-fA-F0-9]{40}$' })),
  parentFingerprint: Type.Optional(Type.String({ pattern: '^0x[a-fA-F0-9]{64}$' })),
  deviceId: Type.Optional(Type.String()),
  name: Type.Optional(Type.String()),
  description: Type.Optional(Type.String()),
});

export const FingerprintParam = Type.Object({
  fingerprint: Type.String({ pattern: '^0x[a-fA-F0-9]{64}$' }),
});

export const PaginationQuery = Type.Object({
  offset: Type.Optional(Type.Number({ minimum: 0, default: 0 })),
  limit: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 20 })),
});

export const OwnerDIDQuery = Type.Object({
  ownerDID: Type.String({ minLength: 8, pattern: '^did:(ethr|key):' }),
  offset: Type.Optional(Type.Number({ minimum: 0, default: 0 })),
  limit: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 20 })),
});

// Response schemas
export const AgentResponse = Type.Object({
  fingerprint: Type.String(),
  ownerDID: Type.String(),
  tbaAddress: Type.String(),
  tokenId: Type.String(),
  metadataURI: Type.String(),
  createdAt: Type.Number(),
  state: Type.Number(),
  soulHash: Type.String(),
  identityHash: Type.String(),
  modelConfig: Type.String(),
  metadata: Type.Optional(Type.Any()),
  reputation: Type.Optional(Type.Any()),
});

export const ErrorResponse = Type.Object({
  error: Type.Object({
    code: Type.String(),
    message: Type.String(),
    details: Type.Optional(Type.Any()),
  }),
});

export type CreateAgentBodyType = Static<typeof CreateAgentBody>;
export type FingerprintParamType = Static<typeof FingerprintParam>;
