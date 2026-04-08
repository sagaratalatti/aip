import 'dart:convert';
import 'dart:typed_data';

import 'package:convert/convert.dart';
import 'package:pointycastle/pointycastle.dart';

/// Normalize whitespace for deterministic hashing.
///
/// Replaces \r\n with \n, collapses consecutive whitespace, and trims.
String normalizeWhitespace(String content) {
  return content
      .replaceAll('\r\n', '\n')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();
}

/// Compute keccak256 hash of [input] bytes and return as 0x-prefixed hex.
String _keccak256(Uint8List input) {
  final digest = Digest('Keccak/256');
  final hash = digest.process(input);
  return '0x${hex.encode(hash)}';
}

/// Compute the soul hash from a soul markdown document.
String computeSoulHash(String soulMd) {
  final normalized = normalizeWhitespace(soulMd);
  return _keccak256(Uint8List.fromList(utf8.encode(normalized)));
}

/// Compute the identity hash from an identity markdown document.
String computeIdentityHash(String identityMd) {
  final normalized = normalizeWhitespace(identityMd);
  return _keccak256(Uint8List.fromList(utf8.encode(normalized)));
}

/// Compute the model config hash from a config map.
///
/// Keys are sorted for deterministic serialization, matching the TS SDK
/// behavior of `JSON.stringify(config, Object.keys(config).sort())`.
String computeModelConfigHash(Map<String, dynamic> config) {
  final sortedKeys = config.keys.toList()..sort();
  final sortedMap = {for (final key in sortedKeys) key: config[key]};
  final jsonStr = jsonEncode(sortedMap);
  return _keccak256(Uint8List.fromList(utf8.encode(jsonStr)));
}
