import '../cache/local_cache.dart';
import '../models/reputation.dart';
import '../transport/http_transport.dart';

/// Cache TTL for reputation data: 30 seconds.
const _reputationCacheTtl = 30000;

/// Module handling reputation score queries.
class ReputationModule {
  ReputationModule(this._http, this._cache);

  final HttpTransport _http;
  final LocalCache _cache;

  /// Get the reputation score for an agent.
  Future<ReputationScore> getReputation(String fingerprint) async {
    final cached = _cache.get<ReputationScore>('reputation:$fingerprint');
    if (cached != null) return cached;

    final result = await _http.get<Map<String, dynamic>>(
      '/v1/agents/$fingerprint/reputation',
    );

    final score = ReputationScore.fromJson(result);
    _cache.set('reputation:$fingerprint', score, _reputationCacheTtl);
    return score;
  }
}
