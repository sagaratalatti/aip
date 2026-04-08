/// Agent lifecycle states matching the on-chain enum.
enum LifecycleState {
  active(0),
  inactive(1),
  suspended(2),
  dead(3);

  const LifecycleState(this.value);
  final int value;

  static LifecycleState fromValue(dynamic v) {
    if (v is int) {
      return LifecycleState.values.firstWhere(
        (e) => e.value == v,
        orElse: () => LifecycleState.active,
      );
    }
    // Handle string representation (e.g., from JSON)
    final name = v.toString().toLowerCase();
    return LifecycleState.values.firstWhere(
      (e) => e.name == name,
      orElse: () => LifecycleState.active,
    );
  }
}

/// A state transition event.
class StateTransition {
  StateTransition({
    required this.from,
    required this.to,
    required this.fingerprint,
    this.reason,
    required this.timestamp,
    required this.initiator,
  });

  factory StateTransition.fromJson(Map<String, dynamic> json) {
    return StateTransition(
      from: LifecycleState.fromValue(json['from']),
      to: LifecycleState.fromValue(json['to']),
      fingerprint: json['fingerprint'] as String,
      reason: json['reason'] as String?,
      timestamp: json['timestamp'] as int,
      initiator: json['initiator'] as String,
    );
  }

  final LifecycleState from;
  final LifecycleState to;
  final String fingerprint;
  final String? reason;
  final int timestamp;
  final String initiator;

  Map<String, dynamic> toJson() {
    return {
      'from': from.value,
      'to': to.value,
      'fingerprint': fingerprint,
      'reason': reason,
      'timestamp': timestamp,
      'initiator': initiator,
    };
  }
}
