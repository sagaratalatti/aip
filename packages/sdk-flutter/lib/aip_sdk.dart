/// Dart SDK for the Agent Identity Protocol (AIP).
///
/// Provides a client for interacting with the AIP API gateway, including
/// agent management, SIWA authentication, reputation scoring, trust graph
/// queries, lifecycle state tracking, and MPC-based signing.
///
/// ```dart
/// import 'package:aip_sdk/aip_sdk.dart';
///
/// final client = AIPClient.create(
///   AIPConfig(apiKey: 'your-api-key', network: 'testnet'),
/// );
///
/// final agent = await client.getAgent('0xabc...');
/// print(agent.fingerprint);
/// ```
library aip_sdk;

// Main client
export 'src/client.dart' show AIPClient;
export 'src/config.dart'
    show
        AIPConfig,
        ChainConfig,
        chains,
        ReputationWeights,
        decayLambda,
        maxScore,
        minScore,
        trustPathDecayFactor,
        maxTrustPathHops,
        inactivityThresholdDays,
        disputeReviewPeriodHours,
        appealWindowDays,
        sessionKeyLifetimeHours,
        siwaChallengeExpiryMinutes;

// Transport (for advanced usage)
export 'src/transport/http_transport.dart'
    show HttpTransport, HttpTransportConfig;

// Models
export 'src/models/agent.dart'
    show
        AgentDetails,
        AgentIdentity,
        AgentMetadata,
        CreateAgentInput,
        ModelConfig;
export 'src/models/auth.dart'
    show
        AuthenticateParams,
        AuthSession,
        SIWAChallenge,
        SIWAResponse,
        SIWAVerification;
export 'src/models/common.dart'
    show PaginatedResult, TxReceipt, Fingerprint, Address, DID, Hex, TransactionHash;
export 'src/models/graph.dart'
    show GraphData, GraphEdge, GraphEdgeType, GraphNode, GraphNodeType, TrustPath;
export 'src/models/lifecycle.dart' show LifecycleState, StateTransition;
export 'src/models/reputation.dart'
    show ReputationMetricId, ReputationMetrics, ReputationScore;

// Modules (for advanced/direct usage)
export 'src/modules/auth_module.dart' show MessageSigner;
export 'src/modules/signing_module.dart'
    show SignMessageParams, SendTransactionParams;

// Utilities
export 'src/utils/fingerprint.dart'
    show computeSoulHash, computeIdentityHash, computeModelConfigHash, normalizeWhitespace;
export 'src/utils/did.dart' show isValidDID, validateDID, parseDID;

// Cache
export 'src/cache/local_cache.dart' show LocalCache;

// Errors
export 'src/errors/errors.dart'
    show AIPErrorCode, SDKError, NetworkError, AuthenticationError;
