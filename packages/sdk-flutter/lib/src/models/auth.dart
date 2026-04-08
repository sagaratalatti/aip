import 'lifecycle.dart';

/// SIWA challenge issued by the server.
class SIWAChallenge {
  SIWAChallenge({
    required this.domain,
    required this.agentDID,
    required this.uri,
    required this.version,
    required this.chainId,
    required this.nonce,
    required this.issuedAt,
    required this.expirationTime,
    required this.capabilities,
    required this.reputationScore,
  });

  factory SIWAChallenge.fromJson(Map<String, dynamic> json) {
    return SIWAChallenge(
      domain: json['domain'] as String,
      agentDID: json['agentDID'] as String,
      uri: json['uri'] as String,
      version: json['version'] as String,
      chainId: json['chainId'] as int,
      nonce: json['nonce'] as String,
      issuedAt: json['issuedAt'] as String,
      expirationTime: json['expirationTime'] as String,
      capabilities: (json['capabilities'] as List<dynamic>)
          .map((e) => e as String)
          .toList(),
      reputationScore: (json['reputationScore'] as num).toDouble(),
    );
  }

  final String domain;
  final String agentDID;
  final String uri;
  final String version;
  final int chainId;
  final String nonce;
  final String issuedAt;
  final String expirationTime;
  final List<String> capabilities;
  final double reputationScore;

  Map<String, dynamic> toJson() {
    return {
      'domain': domain,
      'agentDID': agentDID,
      'uri': uri,
      'version': version,
      'chainId': chainId,
      'nonce': nonce,
      'issuedAt': issuedAt,
      'expirationTime': expirationTime,
      'capabilities': capabilities,
      'reputationScore': reputationScore,
    };
  }
}

/// SIWA response containing signed message.
class SIWAResponse {
  SIWAResponse({
    required this.message,
    required this.signature,
    required this.agentDID,
    required this.capabilities,
  });

  factory SIWAResponse.fromJson(Map<String, dynamic> json) {
    return SIWAResponse(
      message: json['message'] as String,
      signature: json['signature'] as String,
      agentDID: json['agentDID'] as String,
      capabilities: (json['capabilities'] as List<dynamic>)
          .map((e) => e as String)
          .toList(),
    );
  }

  final String message;
  final String signature;
  final String agentDID;
  final List<String> capabilities;

  Map<String, dynamic> toJson() {
    return {
      'message': message,
      'signature': signature,
      'agentDID': agentDID,
      'capabilities': capabilities,
    };
  }
}

/// Verification result from SIWA flow.
class SIWAVerification {
  SIWAVerification({
    required this.valid,
    required this.agentDID,
    required this.fingerprint,
    required this.capabilities,
    required this.reputationScore,
    required this.state,
    this.sessionId,
  });

  factory SIWAVerification.fromJson(Map<String, dynamic> json) {
    return SIWAVerification(
      valid: json['valid'] as bool,
      agentDID: json['agentDID'] as String,
      fingerprint: json['fingerprint'] as String,
      capabilities: (json['capabilities'] as List<dynamic>)
          .map((e) => e as String)
          .toList(),
      reputationScore: (json['reputationScore'] as num).toDouble(),
      state: LifecycleState.fromValue(json['state']),
      sessionId: json['sessionId'] as String?,
    );
  }

  final bool valid;
  final String agentDID;
  final String fingerprint;
  final List<String> capabilities;
  final double reputationScore;
  final LifecycleState state;
  final String? sessionId;

  Map<String, dynamic> toJson() {
    return {
      'valid': valid,
      'agentDID': agentDID,
      'fingerprint': fingerprint,
      'capabilities': capabilities,
      'reputationScore': reputationScore,
      'state': state.value,
      if (sessionId != null) 'sessionId': sessionId,
    };
  }
}

/// Parameters for initiating authentication.
class AuthenticateParams {
  AuthenticateParams({
    required this.domain,
    required this.agentDID,
    required this.capabilities,
  });

  final String domain;
  final String agentDID;
  final List<String> capabilities;

  Map<String, dynamic> toJson() {
    return {
      'domain': domain,
      'agentDID': agentDID,
      'capabilities': capabilities,
    };
  }
}

/// Authenticated session details.
class AuthSession {
  AuthSession({
    required this.sessionId,
    required this.agentDID,
    required this.capabilities,
    required this.expiresAt,
  });

  factory AuthSession.fromJson(Map<String, dynamic> json) {
    return AuthSession(
      sessionId: json['sessionId'] as String,
      agentDID: json['agentDID'] as String,
      capabilities: (json['capabilities'] as List<dynamic>)
          .map((e) => e as String)
          .toList(),
      expiresAt: json['expiresAt'] as String,
    );
  }

  final String sessionId;
  final String agentDID;
  final List<String> capabilities;
  final String expiresAt;

  Map<String, dynamic> toJson() {
    return {
      'sessionId': sessionId,
      'agentDID': agentDID,
      'capabilities': capabilities,
      'expiresAt': expiresAt,
    };
  }
}
