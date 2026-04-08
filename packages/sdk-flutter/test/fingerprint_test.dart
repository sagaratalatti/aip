import 'package:aip_sdk/aip_sdk.dart';
import 'package:test/test.dart';

void main() {
  group('normalizeWhitespace', () {
    test('collapses multiple spaces', () {
      expect(normalizeWhitespace('hello   world'), equals('hello world'));
    });

    test('replaces \\r\\n with \\n then collapses', () {
      expect(
        normalizeWhitespace('hello\r\nworld'),
        equals('hello world'),
      );
    });

    test('trims leading and trailing whitespace', () {
      expect(normalizeWhitespace('  hello  '), equals('hello'));
    });

    test('handles tabs and newlines', () {
      expect(
        normalizeWhitespace('hello\t\n\tworld'),
        equals('hello world'),
      );
    });

    test('returns empty string for whitespace-only input', () {
      expect(normalizeWhitespace('   \t\n  '), equals(''));
    });
  });

  group('computeSoulHash', () {
    test('returns a 0x-prefixed hex string', () {
      final hash = computeSoulHash('test soul document');
      expect(hash.startsWith('0x'), isTrue);
      expect(hash.length, equals(66)); // 0x + 64 hex chars
    });

    test('produces deterministic output', () {
      final hash1 = computeSoulHash('test soul document');
      final hash2 = computeSoulHash('test soul document');
      expect(hash1, equals(hash2));
    });

    test('normalizes whitespace before hashing', () {
      final hash1 = computeSoulHash('hello   world');
      final hash2 = computeSoulHash('hello world');
      expect(hash1, equals(hash2));
    });

    test('different inputs produce different hashes', () {
      final hash1 = computeSoulHash('document A');
      final hash2 = computeSoulHash('document B');
      expect(hash1, isNot(equals(hash2)));
    });
  });

  group('computeIdentityHash', () {
    test('returns a 0x-prefixed 32-byte hash', () {
      final hash = computeIdentityHash('identity doc');
      expect(hash.startsWith('0x'), isTrue);
      expect(hash.length, equals(66));
    });

    test('produces deterministic output', () {
      final hash1 = computeIdentityHash('identity doc');
      final hash2 = computeIdentityHash('identity doc');
      expect(hash1, equals(hash2));
    });
  });

  group('computeModelConfigHash', () {
    test('returns a 0x-prefixed 32-byte hash', () {
      final hash = computeModelConfigHash({
        'modelName': 'gpt-4',
        'modelVersion': '1.0',
        'provider': 'openai',
        'capabilities': ['chat'],
      });
      expect(hash.startsWith('0x'), isTrue);
      expect(hash.length, equals(66));
    });

    test('sorts keys for deterministic hashing', () {
      final hash1 = computeModelConfigHash({
        'provider': 'openai',
        'modelName': 'gpt-4',
        'modelVersion': '1.0',
        'capabilities': ['chat'],
      });
      final hash2 = computeModelConfigHash({
        'modelName': 'gpt-4',
        'capabilities': ['chat'],
        'provider': 'openai',
        'modelVersion': '1.0',
      });
      expect(hash1, equals(hash2));
    });

    test('different configs produce different hashes', () {
      final hash1 = computeModelConfigHash({
        'modelName': 'gpt-4',
        'provider': 'openai',
      });
      final hash2 = computeModelConfigHash({
        'modelName': 'claude-3',
        'provider': 'anthropic',
      });
      expect(hash1, isNot(equals(hash2)));
    });
  });
}
