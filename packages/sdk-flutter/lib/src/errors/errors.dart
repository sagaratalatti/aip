/// Error codes matching the shared AIPErrorCode enum.
enum AIPErrorCode {
  agentNotFound('AGENT_NOT_FOUND'),
  agentAlreadyExists('AGENT_ALREADY_EXISTS'),
  invalidFingerprint('INVALID_FINGERPRINT'),
  invalidDid('INVALID_DID'),
  invalidMetadata('INVALID_METADATA'),
  agentSuspended('AGENT_SUSPENDED'),
  agentDead('AGENT_DEAD'),
  agentInactive('AGENT_INACTIVE'),
  unauthorized('UNAUTHORIZED'),
  nonceExpired('NONCE_EXPIRED'),
  nonceAlreadyUsed('NONCE_ALREADY_USED'),
  signatureInvalid('SIGNATURE_INVALID'),
  sessionExpired('SESSION_EXPIRED'),
  challengeExpired('CHALLENGE_EXPIRED'),
  mpcSigningFailed('MPC_SIGNING_FAILED'),
  sessionKeyExpired('SESSION_KEY_EXPIRED'),
  insufficientThreshold('INSUFFICIENT_THRESHOLD'),
  invalidMetric('INVALID_METRIC'),
  scoreOutOfRange('SCORE_OUT_OF_RANGE'),
  oracleUnauthorized('ORACLE_UNAUTHORIZED'),
  graphDepthExceeded('GRAPH_DEPTH_EXCEEDED'),
  nodeNotFound('NODE_NOT_FOUND'),
  rateLimited('RATE_LIMITED'),
  internalError('INTERNAL_ERROR'),
  chainError('CHAIN_ERROR'),
  ipfsError('IPFS_ERROR'),
  kycRequired('KYC_REQUIRED'),
  kycLevelInsufficient('KYC_LEVEL_INSUFFICIENT'),
  agentLimitReached('AGENT_LIMIT_REACHED');

  const AIPErrorCode(this.value);
  final String value;

  static AIPErrorCode fromString(String code) {
    return AIPErrorCode.values.firstWhere(
      (e) => e.value == code,
      orElse: () => AIPErrorCode.internalError,
    );
  }
}

/// Base SDK error.
class SDKError implements Exception {
  SDKError(this.code, this.message, [this.cause]);

  final AIPErrorCode code;
  final String message;
  final Object? cause;

  @override
  String toString() => 'SDKError(${code.value}): $message';
}

/// Network-level error (connection failures, timeouts).
class NetworkError extends SDKError {
  NetworkError(String message, [Object? cause])
      : super(AIPErrorCode.chainError, message, cause);

  @override
  String toString() => 'NetworkError: $message';
}

/// Authentication error (invalid credentials, expired sessions).
class AuthenticationError extends SDKError {
  AuthenticationError(String message, [Object? cause])
      : super(AIPErrorCode.unauthorized, message, cause);

  @override
  String toString() => 'AuthenticationError: $message';
}
