// Main client
export { AIPClient, type AIPConfig } from './AIPClient.js';

// Transport (for advanced usage)
export { HttpTransport, type HttpTransportConfig } from './transport/HttpTransport.js';
export { ChainTransport, type ChainTransportConfig } from './transport/ChainTransport.js';

// Utilities
export { computeSoulHash, computeIdentityHash, computeModelConfigHash } from './utils/fingerprint.js';
export { isValidDID, validateDID, parseDID } from './utils/did.js';

// Errors
export { SDKError, NetworkError, AuthenticationError } from './errors/index.js';

// Auth types
export type { AuthenticateParams, AuthSession } from './modules/auth.js';

// Re-export shared types for convenience
export type {
  AgentDetails,
  AgentIdentity,
  AgentMetadata,
  CreateAgentInput,
  ModelConfig,
  ReputationScore,
  ReputationMetrics,
  SIWAChallenge,
  SIWAResponse,
  SIWAVerification,
  AuthSession as SharedAuthSession,
  GraphData,
  GraphNode,
  GraphEdge,
  TrustPath,
  LifecycleState,
  StateTransition,
  Fingerprint,
  TxReceipt,
  PaginatedResult,
} from '@aip/shared';
