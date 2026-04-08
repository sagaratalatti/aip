// ignore_for_file: unused_local_variable, avoid_print
import 'package:aip_sdk/aip_sdk.dart';

Future<void> main() async {
  // Initialize the client
  final client = AIPClient.create(
    AIPConfig(
      apiKey: 'your-api-key',
      apiUrl: 'https://api.aip-protocol.io',
      network: 'testnet',
    ),
  );

  try {
    // ── Create an agent ──
    final agent = await client.createAgent(
      CreateAgentInput(
        soulMd: '# My Agent\nA helpful assistant.',
        identityMd: '# Identity\nTrust-worthy agent.',
        modelConfig: ModelConfig(
          modelName: 'gpt-4',
          modelVersion: '1.0',
          provider: 'openai',
          capabilities: ['chat', 'analysis'],
        ),
        ownerDID: 'did:ethr:0x1234567890abcdef1234567890abcdef12345678',
        name: 'My Agent',
        description: 'A helpful AI assistant',
      ),
    );
    print('Created agent: ${agent.fingerprint}');

    // ── Get an agent ──
    final fetched = await client.getAgent(agent.fingerprint);
    print('Agent state: ${fetched.state}');

    // ── Get agents by owner ──
    final owned = await client.getAgentsByOwner(
      'did:ethr:0x1234567890abcdef1234567890abcdef12345678',
      offset: 0,
      limit: 10,
    );
    print('Owned agents: ${owned.total}');

    // ── Get reputation ──
    final reputation = await client.getReputation(agent.fingerprint);
    print('Reputation: ${reputation.decayed} (raw: ${reputation.raw})');

    // ── Get trust graph ──
    final graph = await client.getGraph(agent.fingerprint, depth: 2);
    print('Graph nodes: ${graph.nodes.length}, edges: ${graph.edges.length}');

    // ── Get lifecycle state ──
    final state = await client.getState(agent.fingerprint);
    print('Lifecycle state: $state');

    // ── SIWA Authentication ──
    final session = await client.authenticate(
      AuthenticateParams(
        domain: 'example.com',
        agentDID: 'did:ethr:0xabc',
        capabilities: ['read', 'write'],
      ),
      (message) async {
        // In a real app, sign with a wallet or MPC key
        return '0xsignature...';
      },
    );
    print('Session: ${session.sessionId}, expires: ${session.expiresAt}');

    // ── Sign a message ──
    final signature = await client.signMessage(
      agent.fingerprint,
      'Hello, AIP!',
    );
    print('Signature: $signature');

    // ── Send a transaction ──
    final receipt = await client.sendTransaction(
      fingerprint: agent.fingerprint,
      to: '0x1234567890abcdef1234567890abcdef12345678',
      value: BigInt.from(1000000000000000000), // 1 ETH
    );
    print('Tx hash: ${receipt.hash}, status: ${receipt.status}');

    // ── Utility functions ──
    final soulHash = computeSoulHash('# My Agent\nA helpful assistant.');
    print('Soul hash: $soulHash');

    final isValid = isValidDID('did:ethr:0xabc');
    print('DID valid: $isValid');

    final parsed = parseDID('did:ethr:0xabc');
    print('DID method: ${parsed.method}, id: ${parsed.identifier}');

    // ── Cache management ──
    client.clearCache();

    // ── Cleanup ──
    client.close();
  } catch (e) {
    if (e is SDKError) {
      print('SDK Error [${e.code.value}]: ${e.message}');
    } else if (e is NetworkError) {
      print('Network Error: ${e.message}');
    } else {
      print('Error: $e');
    }
    client.close();
  }
}
