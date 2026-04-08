import '../cache/local_cache.dart';
import '../models/lifecycle.dart';
import '../transport/http_transport.dart';

/// Cache TTL for lifecycle state: 10 seconds.
const _stateCacheTtl = 10000;

/// Module handling agent lifecycle state queries.
class LifecycleModule {
  LifecycleModule(this._http, this._cache);

  final HttpTransport _http;
  final LocalCache _cache;

  /// Get the current lifecycle state of an agent.
  Future<LifecycleState> getState(String fingerprint) async {
    final cached = _cache.get<LifecycleState>('state:$fingerprint');
    if (cached != null) return cached;

    final result = await _http.get<Map<String, dynamic>>(
      '/v1/agents/$fingerprint',
    );

    final state = LifecycleState.fromValue(result['state']);
    _cache.set('state:$fingerprint', state, _stateCacheTtl);
    return state;
  }
}
