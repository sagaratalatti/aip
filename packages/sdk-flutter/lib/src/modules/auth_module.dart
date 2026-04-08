import '../errors/errors.dart';
import '../models/auth.dart';
import '../transport/http_transport.dart';

/// Callback type for signing a message. Returns a 0x-prefixed hex signature.
typedef MessageSigner = Future<String> Function(String message);

/// Module handling SIWA authentication flows.
class AuthModule {
  AuthModule(this._http);

  final HttpTransport _http;

  /// Request a SIWA challenge from the server.
  Future<({SIWAChallenge challenge, String message})> getChallenge(
    AuthenticateParams params,
  ) async {
    final result = await _http.post<Map<String, dynamic>>(
      '/v1/auth/siwa/challenge',
      body: params.toJson(),
    );

    return (
      challenge:
          SIWAChallenge.fromJson(result['challenge'] as Map<String, dynamic>),
      message: result['message'] as String,
    );
  }

  /// Verify a signed SIWA message.
  Future<SIWAVerification> verify(
    String message,
    String signature,
    String nonce,
  ) async {
    final result = await _http.post<Map<String, dynamic>>(
      '/v1/auth/siwa/verify',
      body: {
        'message': message,
        'signature': signature,
        'nonce': nonce,
      },
    );

    return SIWAVerification.fromJson(result);
  }

  /// Full authentication flow: get challenge, sign it, and verify.
  Future<AuthSession> authenticate(
    AuthenticateParams params,
    MessageSigner signer,
  ) async {
    final challengeResult = await getChallenge(params);
    final signature = await signer(challengeResult.message);
    final verification = await verify(
      challengeResult.message,
      signature,
      challengeResult.challenge.nonce,
    );

    if (!verification.valid) {
      throw AuthenticationError('SIWA authentication failed');
    }

    return AuthSession(
      sessionId: verification.sessionId ?? '',
      agentDID: verification.agentDID,
      capabilities: verification.capabilities,
      expiresAt: DateTime.now()
          .add(const Duration(hours: 1))
          .toUtc()
          .toIso8601String(),
    );
  }
}
