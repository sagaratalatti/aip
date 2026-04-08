// Handlers
export {
  register,
  getIdentity,
  getReputation,
  authenticate,
  getTrustPath,
  getGraph,
  sign,
  sendTx,
  getLifecycle,
  interact,
  type RegisterOutput,
  type IdentityOutput,
  type ReputationOutput,
  type AuthenticateOutput,
  type TrustPathOutput,
  type GraphOutput,
  type SignOutput,
  type SendTxOutput,
  type LifecycleOutput,
  type InteractOutput,
} from './handlers/index.js';

// Types
export type { ToolContext, AgentCoreConfig, ToolResult, ToolHandler } from './handlers/types.js';

// Schemas
export {
  RegisterInputSchema,
  IdentityInputSchema,
  ReputationInputSchema,
  AuthenticateInputSchema,
  TrustPathInputSchema,
  GraphInputSchema,
  SignInputSchema,
  SendTxInputSchema,
  LifecycleInputSchema,
  InteractInputSchema,
  type RegisterInput,
  type IdentityInput,
  type ReputationInput,
  type AuthenticateInput,
  type TrustPathInput,
  type GraphInput,
  type SignInput,
  type SendTxInput,
  type LifecycleInput,
  type InteractInput,
} from './schemas/inputs.js';

// Formatters
export { scoreTier, formatMetrics, type ReputationTier } from './formatters/reputation.js';
export { stateLabel, truncateFingerprint } from './formatters/identity.js';

// Validation
export { isValidFingerprint, assertFingerprint } from './validation/fingerprint.js';
export { isValidDID, assertDID } from './validation/did.js';

// Errors
export { ToolError } from './errors.js';
