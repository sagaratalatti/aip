import 'dart:convert';

import 'package:http/http.dart' as http;

import '../errors/errors.dart';

/// Configuration for the HTTP transport layer.
class HttpTransportConfig {
  HttpTransportConfig({
    required this.baseUrl,
    required this.apiKey,
    this.timeout = const Duration(seconds: 30),
  });

  final String baseUrl;
  final String apiKey;
  final Duration timeout;
}

/// HTTP transport for communicating with the AIP API.
///
/// Uses the `http` package (not dio) per project requirements.
class HttpTransport {
  HttpTransport(HttpTransportConfig config)
      : _baseUrl = config.baseUrl.replaceAll(RegExp(r'/$'), ''),
        _apiKey = config.apiKey,
        _timeout = config.timeout;

  final String _baseUrl;
  final String _apiKey;
  final Duration _timeout;
  final http.Client _client = http.Client();

  /// Perform a GET request.
  Future<T> get<T>(
    String path, {
    Map<String, String>? params,
    T Function(Map<String, dynamic>)? fromJson,
  }) async {
    final uri = Uri.parse('$_baseUrl$path').replace(
      queryParameters: params,
    );
    return _request<T>('GET', uri, fromJson: fromJson);
  }

  /// Perform a POST request with an optional JSON body.
  Future<T> post<T>(
    String path, {
    Map<String, dynamic>? body,
    T Function(Map<String, dynamic>)? fromJson,
  }) async {
    final uri = Uri.parse('$_baseUrl$path');
    return _request<T>('POST', uri, body: body, fromJson: fromJson);
  }

  Future<T> _request<T>(
    String method,
    Uri uri, {
    Map<String, dynamic>? body,
    T Function(Map<String, dynamic>)? fromJson,
  }) async {
    try {
      final headers = {
        'X-API-Key': _apiKey,
        'Accept': 'application/json',
        if (body != null) 'Content-Type': 'application/json',
      };

      final http.Response response;
      switch (method) {
        case 'GET':
          response = await _client
              .get(uri, headers: headers)
              .timeout(_timeout);
        case 'POST':
          response = await _client
              .post(
                uri,
                headers: headers,
                body: body != null ? jsonEncode(body) : null,
              )
              .timeout(_timeout);
        default:
          throw SDKError(AIPErrorCode.internalError, 'Unsupported method: $method');
      }

      if (response.statusCode < 200 || response.statusCode >= 300) {
        Map<String, dynamic> errorBody;
        try {
          errorBody = jsonDecode(response.body) as Map<String, dynamic>;
        } catch (_) {
          errorBody = {};
        }

        final errorData = errorBody['error'] as Map<String, dynamic>?;
        final code = errorData?['code'] as String?;
        final message =
            errorData?['message'] as String? ?? 'HTTP ${response.statusCode}';

        throw SDKError(
          code != null
              ? AIPErrorCode.fromString(code)
              : AIPErrorCode.internalError,
          message,
        );
      }

      final decoded = jsonDecode(response.body);
      if (fromJson != null && decoded is Map<String, dynamic>) {
        return fromJson(decoded);
      }
      return decoded as T;
    } on SDKError {
      rethrow;
    } catch (err) {
      throw NetworkError('Request failed: $uri', err);
    }
  }

  /// Close the underlying HTTP client.
  void close() {
    _client.close();
  }
}
