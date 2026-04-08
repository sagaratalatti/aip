import { z } from 'zod';

const fingerprint = z.string().regex(/^0x[a-fA-F0-9]{64}$/, 'Invalid fingerprint');
const did = z.string().regex(/^did:(ethr:0x[a-fA-F0-9]{40}|key:z[a-zA-Z0-9]+)$/, 'Invalid DID');
const hexAddress = z.string().regex(/^0x[a-fA-F0-9]{40}$/, 'Invalid address');

export const RegisterInputSchema = z.object({
  ownerDID: did,
  soulMd: z.string().min(1, 'soulMd is required'),
  identityMd: z.string().min(1, 'identityMd is required'),
  modelConfig: z.object({
    modelName: z.string().min(1),
    modelVersion: z.string().min(1),
    provider: z.string().min(1),
    capabilities: z.array(z.string()).min(1),
    parameters: z.record(z.unknown()).optional(),
  }),
  name: z.string().optional(),
  description: z.string().optional(),
});

export const IdentityInputSchema = z.object({
  fingerprint,
});

export const ReputationInputSchema = z.object({
  fingerprint,
});

export const AuthenticateInputSchema = z.object({
  fingerprint,
  domain: z.string().min(1, 'domain is required'),
  capabilities: z.array(z.string()).min(1, 'at least one capability required'),
});

export const TrustPathInputSchema = z.object({
  fromFingerprint: fingerprint,
  toFingerprint: fingerprint,
});

export const GraphInputSchema = z.object({
  fingerprint,
  depth: z.number().int().min(1).max(3).default(1),
});

export const SignInputSchema = z.object({
  fingerprint,
  message: z.string().min(1, 'message is required'),
});

export const SendTxInputSchema = z.object({
  fingerprint,
  to: hexAddress,
  value: z.string().optional(),
  data: z.string().optional(),
});

export const LifecycleInputSchema = z.object({
  fingerprint,
});

export const InteractInputSchema = z.object({
  fromFingerprint: fingerprint,
  toFingerprint: fingerprint,
  type: z.string().min(1, 'interaction type is required'),
  metadata: z.record(z.unknown()).optional(),
});

export type RegisterInput = z.infer<typeof RegisterInputSchema>;
export type IdentityInput = z.infer<typeof IdentityInputSchema>;
export type ReputationInput = z.infer<typeof ReputationInputSchema>;
export type AuthenticateInput = z.infer<typeof AuthenticateInputSchema>;
export type TrustPathInput = z.infer<typeof TrustPathInputSchema>;
export type GraphInput = z.infer<typeof GraphInputSchema>;
export type SignInput = z.infer<typeof SignInputSchema>;
export type SendTxInput = z.infer<typeof SendTxInputSchema>;
export type LifecycleInput = z.infer<typeof LifecycleInputSchema>;
export type InteractInput = z.infer<typeof InteractInputSchema>;
