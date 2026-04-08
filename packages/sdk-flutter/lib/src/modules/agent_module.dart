import '../cache/local_cache.dart';
import '../models/agent.dart';
import '../models/common.dart';
import '../transport/http_transport.dart';
import '../utils/did.dart';
import '../utils/fingerprint.dart';

/// Cache TTL for agent data: 60 seconds.
const _agentCacheTtl = 60000;

/// Module handling agent CRUD operations.
class AgentModule {
  AgentModule(this._http, this._cache);

  final HttpTransport _http;
  final LocalCache _cache;

  /// Create a new agent.
  Future<AgentDetails> createAgent(CreateAgentInput input) async {
    validateDID(input.ownerDID);

    // Pre-compute hashes for local validation
    computeSoulHash(input.soulMd);
    computeIdentityHash(input.identityMd);
    computeModelConfigHash(input.modelConfig.toJson());

    final result = await _http.post<Map<String, dynamic>>(
      '/v1/agents',
      body: input.toJson(),
    );

    final agent = AgentDetails.fromJson(result);

    // Cache the newly created agent
    _cache.set('agent:${agent.fingerprint}', agent, _agentCacheTtl);
    return agent;
  }

  /// Get an agent by fingerprint.
  Future<AgentDetails> getAgent(String fingerprint) async {
    final cached = _cache.get<AgentDetails>('agent:$fingerprint');
    if (cached != null) return cached;

    final result = await _http.get<Map<String, dynamic>>(
      '/v1/agents/$fingerprint',
    );

    final agent = AgentDetails.fromJson(result);
    _cache.set('agent:$fingerprint', agent, _agentCacheTtl);
    return agent;
  }

  /// Get agents owned by a specific DID.
  Future<PaginatedResult<AgentDetails>> getAgentsByOwner(
    String ownerDID, {
    int offset = 0,
    int limit = 20,
  }) async {
    final result = await _http.get<Map<String, dynamic>>(
      '/v1/agents',
      params: {
        'ownerDID': ownerDID,
        'offset': offset.toString(),
        'limit': limit.toString(),
      },
    );

    return PaginatedResult.fromJson(result, AgentDetails.fromJson);
  }
}
