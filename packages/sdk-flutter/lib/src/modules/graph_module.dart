import '../cache/local_cache.dart';
import '../models/graph.dart';
import '../transport/http_transport.dart';

/// Cache TTL for graph data: 2 minutes.
const _graphCacheTtl = 120000;

/// Module handling trust graph queries.
class GraphModule {
  GraphModule(this._http, this._cache);

  final HttpTransport _http;
  final LocalCache _cache;

  /// Get connections for an agent at a given depth.
  Future<GraphData> getConnections(String fingerprint, {int depth = 1}) async {
    final cacheKey = 'graph:$fingerprint:$depth';
    final cached = _cache.get<GraphData>(cacheKey);
    if (cached != null) return cached;

    final result = await _http.get<Map<String, dynamic>>(
      '/v1/graph/$fingerprint/connections',
      params: {'depth': depth.toString()},
    );

    final data = GraphData.fromJson(result);
    _cache.set(cacheKey, data, _graphCacheTtl);
    return data;
  }
}
