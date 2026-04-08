import 'cache/local_cache.dart';
import 'config.dart';
import 'models/agent.dart';
import 'models/auth.dart';
import 'models/common.dart';
import 'models/graph.dart';
import 'models/lifecycle.dart';
import 'models/reputation.dart';
import 'modules/agent_module.dart';
import 'modules/auth_module.dart';
import 'modules/graph_module.dart';
import 'modules/lifecycle_module.dart';
import 'modules/reputation_module.dart';
import 'modules/signing_module.dart';
import 'transport/http_transport.dart';

/// Main client for the Agent Identity Protocol SDK.
///
/// Use [AIPClient.create] factory to instantiate.
///
/// ```dart
/// final client = AIPClient.create(
///   AIPConfig(apiKey: 'your-api-key', network: 'testnet'),
/// );
///
/// final agent = await client.getAgent('0xabc...');
/// ```
class AIPClient {
  AIPClient._(this._http, this._cache) {
    _agent = AgentModule(_http, _cache);
    _auth = AuthModule(_http);
    _reputation = ReputationModule(_http, _cache);
    _graph = GraphModule(_http, _cache);
    _lifecycle = LifecycleModule(_http, _cache);
    _signing = SigningModule(_http);
  }

  /// Create a new AIPClient from configuration.
  factory AIPClient.create(AIPConfig config) {
    final http = HttpTransport(
      HttpTransportConfig(
        baseUrl: config.apiUrl,
        apiKey: config.apiKey,
      ),
    );

    final cache = LocalCache();

    return AIPClient._(http, cache);
  }

  final HttpTransport _http;
  final LocalCache _cache;

  late final AgentModule _agent;
  late final AuthModule _auth;
  late final ReputationModule _reputation;
  late final GraphModule _graph;
  late final LifecycleModule _lifecycle;
  late final SigningModule _signing;

  // ── Agent Operations ──

  /// Create a new AI agent.
  Future<AgentDetails> createAgent(CreateAgentInput input) {
    return _agent.createAgent(input);
  }

  /// Get an agent by its fingerprint.
  Future<AgentDetails> getAgent(String fingerprint) {
    return _agent.getAgent(fingerprint);
  }

  /// Get agents owned by a specific DID.
  Future<PaginatedResult<AgentDetails>> getAgentsByOwner(
    String ownerDID, {
    int offset = 0,
    int limit = 20,
  }) {
    return _agent.getAgentsByOwner(ownerDID, offset: offset, limit: limit);
  }

  // ── Authentication (SIWA) ──

  /// Full SIWA authentication flow: challenge -> sign -> verify.
  ///
  /// The [signer] callback receives the challenge message and should return
  /// a 0x-prefixed hex signature.
  Future<AuthSession> authenticate(
    AuthenticateParams params,
    MessageSigner signer,
  ) {
    return _auth.authenticate(params, signer);
  }

  /// Request a SIWA challenge from the server.
  Future<({SIWAChallenge challenge, String message})> getChallenge(
    AuthenticateParams params,
  ) {
    return _auth.getChallenge(params);
  }

  /// Verify a signed SIWA authentication message.
  Future<SIWAVerification> verifyAuthentication(
    String message,
    String signature,
    String nonce,
  ) {
    return _auth.verify(message, signature, nonce);
  }

  // ── Reputation ──

  /// Get the reputation score for an agent.
  Future<ReputationScore> getReputation(String fingerprint) {
    return _reputation.getReputation(fingerprint);
  }

  // ── Signing ──

  /// Sign a message using the agent's MPC key.
  Future<String> signMessage(String fingerprint, String message) {
    return _signing.signMessage(
      SignMessageParams(fingerprint: fingerprint, message: message),
    );
  }

  /// Send a transaction from the agent's token-bound account.
  Future<TxReceipt> sendTransaction({
    required String fingerprint,
    required String to,
    BigInt? value,
    String? data,
  }) {
    return _signing.sendTransaction(
      SendTransactionParams(
        fingerprint: fingerprint,
        to: to,
        value: value,
        data: data,
      ),
    );
  }

  // ── Graph ──

  /// Get the trust graph for an agent at a given depth.
  Future<GraphData> getGraph(String fingerprint, {int depth = 1}) {
    return _graph.getConnections(fingerprint, depth: depth);
  }

  // ── Lifecycle ──

  /// Get the current lifecycle state of an agent.
  Future<LifecycleState> getState(String fingerprint) {
    return _lifecycle.getState(fingerprint);
  }

  // ── Cache Management ──

  /// Clear all cached data.
  void clearCache() {
    _cache.clear();
  }

  /// Close the underlying HTTP client.
  ///
  /// Call this when you are done using the client to free resources.
  void close() {
    _http.close();
  }
}
