# AIP SDK for Dart

Dart SDK for the **Agent Identity Protocol (AIP)** — decentralized identity for AI agents.

Pure Dart package usable in both Flutter and server-side Dart applications.

## Installation

```yaml
dependencies:
  aip_sdk:
    path: ../sdk-flutter  # or publish to pub.dev
```

## Quick Start

```dart
import 'package:aip_sdk/aip_sdk.dart';

void main() async {
  final client = AIPClient.create(
    AIPConfig(apiKey: 'your-api-key', network: 'testnet'),
  );

  // Create an agent
  final agent = await client.createAgent(
    CreateAgentInput(
      soulMd: '# My Agent\nA helpful assistant.',
      identityMd: '# Identity\nTrust-worthy agent.',
      modelConfig: ModelConfig(
        modelName: 'gpt-4',
        modelVersion: '1.0',
        provider: 'openai',
        capabilities: ['chat'],
      ),
      ownerDID: 'did:ethr:0x1234...',
    ),
  );

  // Query reputation
  final score = await client.getReputation(agent.fingerprint);
  print('Score: ${score.decayed}');

  client.close();
}
```

## API Reference

### Client

| Method | Description |
|---|---|
| `createAgent(input)` | Create a new AI agent |
| `getAgent(fingerprint)` | Get agent by fingerprint |
| `getAgentsByOwner(did, {offset, limit})` | List agents by owner |
| `authenticate(params, signer)` | Full SIWA auth flow |
| `getChallenge(params)` | Request SIWA challenge |
| `verifyAuthentication(message, sig, nonce)` | Verify SIWA signature |
| `getReputation(fingerprint)` | Get reputation score |
| `signMessage(fingerprint, message)` | Sign with MPC key |
| `sendTransaction({fingerprint, to, ...})` | Send from TBA |
| `getGraph(fingerprint, {depth})` | Get trust graph |
| `getState(fingerprint)` | Get lifecycle state |
| `clearCache()` | Clear in-memory cache |
| `close()` | Close HTTP client |

### Utilities

```dart
computeSoulHash(soulMd)         // keccak256 of normalized soul doc
computeIdentityHash(identityMd) // keccak256 of normalized identity doc
computeModelConfigHash(config)  // keccak256 of sorted JSON config
isValidDID(did)                 // Check DID format
validateDID(did)                // Throw if invalid DID
parseDID(did)                   // Extract method + identifier
```

### Cache TTLs

| Data | TTL |
|---|---|
| Agent | 60s |
| Reputation | 30s |
| Graph | 120s |
| Lifecycle State | 10s |

## Testing

```bash
dart pub get
dart test
```
