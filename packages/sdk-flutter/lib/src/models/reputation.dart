/// Reputation metric identifiers.
enum ReputationMetricId {
  taskSuccess(0),
  interactionVolume(1),
  trustGraphScore(2),
  ageFactor(3),
  kycLevel(4),
  fraudAbsence(5);

  const ReputationMetricId(this.value);
  final int value;
}

/// Breakdown of individual reputation metrics.
class ReputationMetrics {
  ReputationMetrics({
    required this.taskSuccess,
    required this.interactionVolume,
    required this.trustGraphScore,
    required this.ageFactor,
    required this.kycLevel,
    required this.fraudAbsence,
  });

  factory ReputationMetrics.fromJson(Map<String, dynamic> json) {
    return ReputationMetrics(
      taskSuccess: (json['taskSuccess'] as num).toDouble(),
      interactionVolume: (json['interactionVolume'] as num).toDouble(),
      trustGraphScore: (json['trustGraphScore'] as num).toDouble(),
      ageFactor: (json['ageFactor'] as num).toDouble(),
      kycLevel: (json['kycLevel'] as num).toDouble(),
      fraudAbsence: (json['fraudAbsence'] as num).toDouble(),
    );
  }

  final double taskSuccess;
  final double interactionVolume;
  final double trustGraphScore;
  final double ageFactor;
  final double kycLevel;
  final double fraudAbsence;

  Map<String, dynamic> toJson() {
    return {
      'taskSuccess': taskSuccess,
      'interactionVolume': interactionVolume,
      'trustGraphScore': trustGraphScore,
      'ageFactor': ageFactor,
      'kycLevel': kycLevel,
      'fraudAbsence': fraudAbsence,
    };
  }
}

/// Composite reputation score with decay.
class ReputationScore {
  ReputationScore({
    required this.raw,
    required this.decayed,
    required this.lastUpdated,
    required this.metrics,
  });

  factory ReputationScore.fromJson(Map<String, dynamic> json) {
    return ReputationScore(
      raw: (json['raw'] as num).toDouble(),
      decayed: (json['decayed'] as num).toDouble(),
      lastUpdated: json['lastUpdated'] as int,
      metrics:
          ReputationMetrics.fromJson(json['metrics'] as Map<String, dynamic>),
    );
  }

  final double raw;
  final double decayed;
  final int lastUpdated;
  final ReputationMetrics metrics;

  Map<String, dynamic> toJson() {
    return {
      'raw': raw,
      'decayed': decayed,
      'lastUpdated': lastUpdated,
      'metrics': metrics.toJson(),
    };
  }
}
