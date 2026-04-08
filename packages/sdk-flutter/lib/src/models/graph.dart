import 'lifecycle.dart';

/// Type of node in the trust graph.
enum GraphNodeType {
  agent('agent'),
  human('human'),
  service('service');

  const GraphNodeType(this.value);
  final String value;

  static GraphNodeType fromString(String v) {
    return GraphNodeType.values.firstWhere(
      (e) => e.value == v,
      orElse: () => GraphNodeType.agent,
    );
  }
}

/// Type of edge in the trust graph.
enum GraphEdgeType {
  spawnedBy('SPAWNED_BY'),
  interactedWith('INTERACTED_WITH'),
  ownedBy('OWNED_BY'),
  authenticatedTo('AUTHENTICATED_TO'),
  delegatedTo('DELEGATED_TO');

  const GraphEdgeType(this.value);
  final String value;

  static GraphEdgeType fromString(String v) {
    return GraphEdgeType.values.firstWhere(
      (e) => e.value == v,
      orElse: () => GraphEdgeType.interactedWith,
    );
  }
}

/// A node in the trust graph.
class GraphNode {
  GraphNode({
    required this.id,
    required this.type,
    this.fingerprint,
    this.did,
    this.reputationScore,
    this.state,
  });

  factory GraphNode.fromJson(Map<String, dynamic> json) {
    return GraphNode(
      id: json['id'] as String,
      type: GraphNodeType.fromString(json['type'] as String),
      fingerprint: json['fingerprint'] as String?,
      did: json['did'] as String?,
      reputationScore: json['reputationScore'] != null
          ? (json['reputationScore'] as num).toDouble()
          : null,
      state: json['state'] != null
          ? LifecycleState.fromValue(json['state'])
          : null,
    );
  }

  final String id;
  final GraphNodeType type;
  final String? fingerprint;
  final String? did;
  final double? reputationScore;
  final LifecycleState? state;

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'type': type.value,
      if (fingerprint != null) 'fingerprint': fingerprint,
      if (did != null) 'did': did,
      if (reputationScore != null) 'reputationScore': reputationScore,
      if (state != null) 'state': state!.value,
    };
  }
}

/// An edge in the trust graph.
class GraphEdge {
  GraphEdge({
    required this.id,
    required this.from,
    required this.to,
    required this.type,
    required this.weight,
    required this.timestamp,
    this.metadata,
  });

  factory GraphEdge.fromJson(Map<String, dynamic> json) {
    return GraphEdge(
      id: json['id'] as String,
      from: json['from'] as String,
      to: json['to'] as String,
      type: GraphEdgeType.fromString(json['type'] as String),
      weight: (json['weight'] as num).toDouble(),
      timestamp: json['timestamp'] as int,
      metadata: json['metadata'] as Map<String, dynamic>?,
    );
  }

  final String id;
  final String from;
  final String to;
  final GraphEdgeType type;
  final double weight;
  final int timestamp;
  final Map<String, dynamic>? metadata;

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'from': from,
      'to': to,
      'type': type.value,
      'weight': weight,
      'timestamp': timestamp,
      if (metadata != null) 'metadata': metadata,
    };
  }
}

/// Trust graph data (nodes + edges).
class GraphData {
  GraphData({
    required this.nodes,
    required this.edges,
    required this.depth,
    required this.centerNode,
  });

  factory GraphData.fromJson(Map<String, dynamic> json) {
    return GraphData(
      nodes: (json['nodes'] as List<dynamic>)
          .map((e) => GraphNode.fromJson(e as Map<String, dynamic>))
          .toList(),
      edges: (json['edges'] as List<dynamic>)
          .map((e) => GraphEdge.fromJson(e as Map<String, dynamic>))
          .toList(),
      depth: json['depth'] as int,
      centerNode: json['centerNode'] as String,
    );
  }

  final List<GraphNode> nodes;
  final List<GraphEdge> edges;
  final int depth;
  final String centerNode;

  Map<String, dynamic> toJson() {
    return {
      'nodes': nodes.map((n) => n.toJson()).toList(),
      'edges': edges.map((e) => e.toJson()).toList(),
      'depth': depth,
      'centerNode': centerNode,
    };
  }
}

/// A trust path between two nodes.
class TrustPath {
  TrustPath({
    required this.path,
    required this.score,
    required this.hops,
  });

  factory TrustPath.fromJson(Map<String, dynamic> json) {
    return TrustPath(
      path:
          (json['path'] as List<dynamic>).map((e) => e as String).toList(),
      score: (json['score'] as num).toDouble(),
      hops: json['hops'] as int,
    );
  }

  final List<String> path;
  final double score;
  final int hops;

  Map<String, dynamic> toJson() {
    return {
      'path': path,
      'score': score,
      'hops': hops,
    };
  }
}
