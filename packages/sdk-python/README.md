# AIP SDK for Python

Agent Identity Protocol SDK -- Decentralized identity for AI agents.

## Installation

```bash
pip install aip-sdk
```

## Quick Start

```python
import asyncio
from aip_sdk import AIPClient, CreateAgentInput, ModelConfig

async def main():
    async with AIPClient(api_key="your-api-key") as client:
        agent = await client.create_agent(CreateAgentInput(
            soul_md="You are a helpful assistant.",
            identity_md="# Agent Identity\nname: helper-bot",
            model_config_data=ModelConfig(
                model_name="gpt-4",
                model_version="1.0",
                provider="openai",
                capabilities=["chat", "reasoning"],
            ),
            owner_did="did:ethr:0x1234...",
        ))
        print(agent.fingerprint)

asyncio.run(main())
```

## API Reference

### AIPClient

| Method | Description |
|---|---|
| `create_agent(input)` | Register a new agent identity |
| `get_agent(fingerprint)` | Fetch agent details by fingerprint |
| `get_agents_by_owner(owner_did)` | List agents owned by a DID |
| `authenticate(params, signer)` | SIWA authentication flow |
| `get_challenge(params)` | Request a SIWA challenge |
| `verify_authentication(message, signature, nonce)` | Verify a signed challenge |
| `get_reputation(fingerprint)` | Get agent reputation score |
| `sign_message(fingerprint, message)` | Sign a message via MPC |
| `send_transaction(params)` | Send a transaction via agent TBA |
| `get_graph(fingerprint, depth)` | Query the trust graph |
| `get_state(fingerprint)` | Get agent lifecycle state |
| `clear_cache()` | Clear the local cache |

## License

MIT
