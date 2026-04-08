/// Network chain configuration.
class ChainConfig {
  const ChainConfig({
    required this.id,
    required this.name,
    required this.rpcUrl,
    required this.blockExplorer,
  });

  final int id;
  final String name;
  final String rpcUrl;
  final String blockExplorer;
}

/// Available network chains.
const chains = {
  'arbitrumOne': ChainConfig(
    id: 42161,
    name: 'Arbitrum One',
    rpcUrl: 'https://arb1.arbitrum.io/rpc',
    blockExplorer: 'https://arbiscan.io',
  ),
  'arbitrumSepolia': ChainConfig(
    id: 421614,
    name: 'Arbitrum Sepolia',
    rpcUrl: 'https://sepolia-rollup.arbitrum.io/rpc',
    blockExplorer: 'https://sepolia.arbiscan.io',
  ),
  'localhost': ChainConfig(
    id: 31337,
    name: 'Localhost (Anvil)',
    rpcUrl: 'http://127.0.0.1:8545',
    blockExplorer: '',
  ),
};

/// Map from user-facing network name to chain key.
const _networkMap = {
  'mainnet': 'arbitrumOne',
  'testnet': 'arbitrumSepolia',
  'localhost': 'localhost',
};

/// SDK configuration.
class AIPConfig {
  AIPConfig({
    required this.apiKey,
    this.apiUrl = 'http://localhost:3001',
    this.network = 'testnet',
    this.rpcUrl,
  });

  /// API key for authenticating with the AIP API.
  final String apiKey;

  /// Base URL for the AIP API gateway.
  final String apiUrl;

  /// Network name: 'mainnet', 'testnet', or 'localhost'.
  final String network;

  /// Optional custom RPC URL (overrides the chain default).
  final String? rpcUrl;

  /// Resolve the chain configuration for this config.
  ChainConfig get chain {
    final chainKey = _networkMap[network] ?? 'arbitrumSepolia';
    return chains[chainKey]!;
  }
}

/// Reputation weight constants.
class ReputationWeights {
  static const double taskSuccess = 0.30;
  static const double interactionVolume = 0.15;
  static const double trustGraphScore = 0.20;
  static const double ageFactor = 0.10;
  static const double kycLevel = 0.15;
  static const double fraudAbsence = 0.10;
}

/// Reputation score bounds and decay.
const double decayLambda = 0.01;
const int maxScore = 1000;
const int minScore = 0;
const double trustPathDecayFactor = 0.8;
const int maxTrustPathHops = 5;

/// Lifecycle constants.
const int inactivityThresholdDays = 90;
const int disputeReviewPeriodHours = 72;
const int appealWindowDays = 7;
const int sessionKeyLifetimeHours = 24;
const int siwaChallengeExpiryMinutes = 5;
