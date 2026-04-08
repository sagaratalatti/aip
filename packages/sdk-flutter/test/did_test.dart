import 'package:aip_sdk/aip_sdk.dart';
import 'package:test/test.dart';

void main() {
  group('isValidDID', () {
    test('accepts did:ethr format', () {
      expect(isValidDID('did:ethr:0x1234567890abcdef'), isTrue);
    });

    test('accepts did:key format', () {
      expect(isValidDID('did:key:z6Mki...'), isTrue);
    });

    test('rejects did:web format', () {
      expect(isValidDID('did:web:example.com'), isFalse);
    });

    test('rejects empty string', () {
      expect(isValidDID(''), isFalse);
    });

    test('rejects plain string', () {
      expect(isValidDID('not-a-did'), isFalse);
    });

    test('rejects did without identifier', () {
      expect(isValidDID('did:ethr:'), isFalse);
    });

    test('accepts did:ethr with chain-specific id', () {
      expect(isValidDID('did:ethr:0x1:0xabc123'), isTrue);
    });
  });

  group('validateDID', () {
    test('does not throw for valid DID', () {
      expect(() => validateDID('did:ethr:0xabc'), returnsNormally);
    });

    test('throws ArgumentError for invalid DID', () {
      expect(
        () => validateDID('invalid'),
        throwsA(isA<ArgumentError>()),
      );
    });

    test('error message contains the invalid DID', () {
      expect(
        () => validateDID('bad-did'),
        throwsA(
          predicate(
            (e) =>
                e is ArgumentError && e.message.toString().contains('bad-did'),
          ),
        ),
      );
    });
  });

  group('parseDID', () {
    test('parses did:ethr correctly', () {
      final result = parseDID('did:ethr:0xabc123');
      expect(result.method, equals('ethr'));
      expect(result.identifier, equals('0xabc123'));
    });

    test('parses did:key correctly', () {
      final result = parseDID('did:key:z6Mkiabcdef');
      expect(result.method, equals('key'));
      expect(result.identifier, equals('z6Mkiabcdef'));
    });

    test('handles chain-specific identifiers with colons', () {
      final result = parseDID('did:ethr:0x1:0xabc123');
      expect(result.method, equals('ethr'));
      expect(result.identifier, equals('0x1:0xabc123'));
    });

    test('throws for malformed DID', () {
      expect(
        () => parseDID('did:ethr'),
        throwsA(isA<ArgumentError>()),
      );
    });

    test('throws for single-part string', () {
      expect(
        () => parseDID('invalid'),
        throwsA(isA<ArgumentError>()),
      );
    });
  });
}
