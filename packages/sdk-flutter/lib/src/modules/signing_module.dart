import '../models/common.dart';
import '../transport/http_transport.dart';

/// Parameters for signing a message.
class SignMessageParams {
  SignMessageParams({
    required this.fingerprint,
    required this.message,
  });

  final String fingerprint;
  final String message;
}

/// Parameters for sending a transaction.
class SendTransactionParams {
  SendTransactionParams({
    required this.fingerprint,
    required this.to,
    this.value,
    this.data,
  });

  final String fingerprint;
  final String to;
  final BigInt? value;
  final String? data;
}

/// Module handling MPC signing and transaction sending.
class SigningModule {
  SigningModule(this._http);

  final HttpTransport _http;

  /// Sign a message using the agent's MPC key.
  Future<String> signMessage(SignMessageParams params) async {
    final result = await _http.post<Map<String, dynamic>>(
      '/v1/agents/${params.fingerprint}/sign',
      body: {
        'message': params.message,
      },
    );

    return result['signature'] as String;
  }

  /// Send a transaction from the agent's TBA.
  Future<TxReceipt> sendTransaction(SendTransactionParams params) async {
    final result = await _http.post<Map<String, dynamic>>(
      '/v1/agents/${params.fingerprint}/sign',
      body: {
        'type': 'transaction',
        'to': params.to,
        'value': params.value?.toString() ?? '0',
        'data': params.data ?? '0x',
      },
    );

    return TxReceipt.fromJson(result);
  }
}
