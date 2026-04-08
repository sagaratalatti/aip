import 'package:aip_sdk/aip_sdk.dart';
import 'package:test/test.dart';

void main() {
  late LocalCache cache;

  setUp(() {
    cache = LocalCache();
  });

  group('LocalCache', () {
    test('get returns null for missing key', () {
      expect(cache.get<String>('nonexistent'), isNull);
    });

    test('set and get a value', () {
      cache.set('key1', 'value1', 60000);
      expect(cache.get<String>('key1'), equals('value1'));
    });

    test('stores different types', () {
      cache.set('str', 'hello', 60000);
      cache.set('int', 42, 60000);
      cache.set('map', {'a': 1}, 60000);
      cache.set('list', [1, 2, 3], 60000);

      expect(cache.get<String>('str'), equals('hello'));
      expect(cache.get<int>('int'), equals(42));
      expect(cache.get<Map<String, int>>('map'), equals({'a': 1}));
      expect(cache.get<List<int>>('list'), equals([1, 2, 3]));
    });

    test('expired entries return null', () async {
      cache.set('short-lived', 'value', 1); // 1ms TTL
      await Future<void>.delayed(const Duration(milliseconds: 10));
      expect(cache.get<String>('short-lived'), isNull);
    });

    test('non-expired entries are returned', () {
      cache.set('long-lived', 'value', 60000); // 60s TTL
      expect(cache.get<String>('long-lived'), equals('value'));
    });

    test('delete removes a key', () {
      cache.set('key', 'value', 60000);
      cache.delete('key');
      expect(cache.get<String>('key'), isNull);
    });

    test('clear removes all keys', () {
      cache.set('a', 1, 60000);
      cache.set('b', 2, 60000);
      cache.set('c', 3, 60000);
      cache.clear();
      expect(cache.get<int>('a'), isNull);
      expect(cache.get<int>('b'), isNull);
      expect(cache.get<int>('c'), isNull);
    });

    test('invalidatePattern removes matching keys', () {
      cache.set('agent:0x1', 'a1', 60000);
      cache.set('agent:0x2', 'a2', 60000);
      cache.set('reputation:0x1', 'r1', 60000);

      cache.invalidatePattern('agent:*');

      expect(cache.get<String>('agent:0x1'), isNull);
      expect(cache.get<String>('agent:0x2'), isNull);
      expect(cache.get<String>('reputation:0x1'), equals('r1'));
    });

    test('overwriting a key updates the value and TTL', () {
      cache.set('key', 'old', 60000);
      cache.set('key', 'new', 60000);
      expect(cache.get<String>('key'), equals('new'));
    });

    test('length reflects number of entries', () {
      expect(cache.length, equals(0));
      cache.set('a', 1, 60000);
      cache.set('b', 2, 60000);
      expect(cache.length, equals(2));
      cache.delete('a');
      expect(cache.length, equals(1));
    });
  });
}
