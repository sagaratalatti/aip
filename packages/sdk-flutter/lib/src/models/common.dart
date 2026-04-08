/// A 0x-prefixed hex string fingerprint.
typedef Fingerprint = String;

/// A 0x-prefixed hex string address.
typedef Address = String;

/// A DID string (e.g. did:ethr:0x...).
typedef DID = String;

/// A 0x-prefixed hex string.
typedef Hex = String;

/// A 0x-prefixed transaction hash.
typedef TransactionHash = String;

/// Paginated result set.
class PaginatedResult<T> {
  PaginatedResult({
    required this.items,
    required this.total,
    required this.offset,
    required this.limit,
    required this.hasMore,
  });

  factory PaginatedResult.fromJson(
    Map<String, dynamic> json,
    T Function(Map<String, dynamic>) fromJsonT,
  ) {
    return PaginatedResult<T>(
      items: (json['items'] as List<dynamic>)
          .map((e) => fromJsonT(e as Map<String, dynamic>))
          .toList(),
      total: json['total'] as int,
      offset: json['offset'] as int,
      limit: json['limit'] as int,
      hasMore: json['hasMore'] as bool,
    );
  }

  final List<T> items;
  final int total;
  final int offset;
  final int limit;
  final bool hasMore;

  Map<String, dynamic> toJson(Map<String, dynamic> Function(T) toJsonT) {
    return {
      'items': items.map(toJsonT).toList(),
      'total': total,
      'offset': offset,
      'limit': limit,
      'hasMore': hasMore,
    };
  }
}

/// Transaction receipt.
class TxReceipt {
  TxReceipt({
    required this.hash,
    required this.blockNumber,
    required this.status,
    required this.gasUsed,
  });

  factory TxReceipt.fromJson(Map<String, dynamic> json) {
    return TxReceipt(
      hash: json['hash'] as String,
      blockNumber: json['blockNumber'] as int,
      status: json['status'] as String,
      gasUsed: BigInt.parse(json['gasUsed'].toString()),
    );
  }

  final TransactionHash hash;
  final int blockNumber;
  final String status; // 'success' | 'reverted'
  final BigInt gasUsed;

  Map<String, dynamic> toJson() {
    return {
      'hash': hash,
      'blockNumber': blockNumber,
      'status': status,
      'gasUsed': gasUsed.toString(),
    };
  }
}
