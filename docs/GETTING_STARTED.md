# Getting Started

Step-by-step guide to set up and run the AIP (Agent Identity Protocol) project locally.

---

## Prerequisites

Install the following before proceeding:

| Tool | Version | Installation |
|------|---------|-------------|
| **Node.js** | >= 20.0.0 | [nodejs.org](https://nodejs.org) |
| **pnpm** | 9.12.3 | `corepack enable && corepack prepare pnpm@9.12.3 --activate` |
| **Docker** | Latest | [docker.com](https://www.docker.com/products/docker-desktop) |
| **Foundry** | Latest | `curl -L https://foundry.paradigm.xyz \| bash && foundryup` |
| **Dart** | >= 3.0 | [dart.dev](https://dart.dev/get-dart) (for Flutter SDK) |
| **Python** | >= 3.10 | [python.org](https://www.python.org) (for Python SDK) |

---

## Step 1: Clone and Install Dependencies

```bash
cd /path/to/your/workspace
git clone <repository-url> aip
cd aip

# Install all Node.js dependencies across the monorepo
pnpm install
```

This installs dependencies for all packages: `shared`, `api`, `sdk-ts`, `explorer`, and `subgraph`.

---

## Step 2: Set Up Environment Variables

```bash
# Copy the environment template
cp .env.example .env
```

Edit `.env` and fill in the required values:

```env
# ── Network ──
CHAIN_ID=84532                                     # Base Sepolia (testnet) — or 421614 for Arbitrum Sepolia
RPC_URL=https://sepolia.base.org                   # Base Sepolia public RPC
DEPLOYER_PRIVATE_KEY=                              # Your deployer wallet private key (without 0x prefix is fine)

# ── Supabase ──
SUPABASE_URL=http://localhost:54321                # Local Supabase or cloud URL
SUPABASE_ANON_KEY=                                 # Supabase anon key
SUPABASE_SERVICE_KEY=                              # Supabase service role key

# ── Redis ──
REDIS_URL=redis://localhost:6379

# ── IPFS (optional — dev mode auto-mocks) ──
PINATA_API_KEY=
PINATA_SECRET_KEY=
PINATA_GATEWAY_URL=

# ── Lit Protocol ──
LIT_NETWORK=datil-dev                             # Dev mode for local testing

# ── API Server ──
API_PORT=3001
API_HOST=0.0.0.0
API_CORS_ORIGIN=http://localhost:3000

# ── Explorer ──
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_CHAIN_ID=421614
```

For the Explorer, also create `packages/explorer/.env.local`:

```bash
echo "NEXT_PUBLIC_API_URL=http://localhost:3001" > packages/explorer/.env.local
```

---

## Step 3: Start Infrastructure Services

Start PostgreSQL, Redis, and IPFS via Docker Compose:

```bash
docker compose -f docker/docker-compose.yml up -d
```

This starts:

| Service | Port | Description |
|---------|------|-------------|
| **PostgreSQL 15** | `5432` | Primary database (user: `aip`, password: `aip_dev_password`, db: `aip`) |
| **Redis 7** | `6379` | Caching, sessions, nonces (256MB, LRU eviction) |
| **IPFS (Kubo)** | `5001` (API), `8080` (Gateway) | Metadata storage |

Verify services are running:

```bash
docker compose -f docker/docker-compose.yml ps
```

---

## Step 4: Run Database Migrations

Apply the SQL migrations to your Postgres database:

```bash
# If using local Docker Postgres:
for f in packages/api/migrations/*.sql; do
  psql "postgresql://aip:aip_dev_password@localhost:5432/aip" -f "$f"
done
```

This creates 6 tables:
1. `agents` — Core agent registry
2. `api_keys` — API authentication
3. `interactions` — Activity log
4. `graph_edges` — Trust graph
5. `agent_reputation` — Reputation metrics (6 weighted scores)
6. `agent_kyc` — KYC verification status

If you're using Supabase Cloud, run these migrations via the Supabase SQL Editor dashboard.

---

## Step 5: Build the Shared Package

The shared package must be built first, as other packages depend on it:

```bash
pnpm --filter @aip/shared build
```

Output: `packages/shared/dist/` containing ESM, CJS, and type declarations.

---

## Step 6: Compile Smart Contracts

```bash
cd packages/contracts

# Install Foundry dependencies (OpenZeppelin, ERC-6551)
forge install

# Compile contracts
forge build

# Run all tests (89 tests)
forge test -vvv

# Generate gas snapshot
forge snapshot
```

Expected output: 89 tests passing across 7 test suites.

---

## Step 7: Deploy Contracts (Local Anvil)

For local development, use Anvil (Foundry's local Ethereum node):

```bash
# Terminal 1: Start Anvil
anvil

# Terminal 2: Deploy contracts
cd packages/contracts
forge script script/Deploy.s.sol \
  --rpc-url http://127.0.0.1:8545 \
  --private-key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 \
  --broadcast
```

The deploy script outputs all 5 contract addresses. Update `packages/shared/src/constants/contracts.ts` with the deployed addresses for the `localhost` chain key.

---

## Step 8: Start the API Server

```bash
# Development mode (hot reload via tsx)
pnpm --filter @aip/api dev
```

The API server starts at `http://localhost:3001`. Verify:

```bash
curl http://localhost:3001/health
# {"status":"ok","timestamp":"..."}
```

API documentation is available at `http://localhost:3001/docs` (Swagger UI).

---

## Step 9: Start the Explorer Dashboard

```bash
pnpm --filter @aip/explorer dev
```

Open `http://localhost:3000` in your browser. The Explorer provides:
- **Home** (`/`) — Search agents by fingerprint
- **Agent Profile** (`/agents/[fingerprint]`) — Identity, reputation, graph, activity
- **Graph View** (`/graph`) — Interactive force-directed graph, trust path computation
- **Dashboard** (`/dashboard`) — Agent lookup and overview
- **Create Agent** (`/create`) — 3-step agent creation wizard

---

## Step 10: Build the TypeScript SDK

```bash
pnpm --filter @aip/sdk build
```

Output: `packages/sdk-ts/dist/` with ESM (`index.js`), CJS (`index.cjs`), and type declarations.

Usage in your project:

```typescript
import { AIPClient } from '@aip/sdk';

const client = AIPClient.create({
  apiKey: 'your-api-key',
  apiUrl: 'http://localhost:3001',
  network: 'testnet',
});

// Create an agent
const agent = await client.createAgent({
  ownerDID: 'did:ethr:0x1234...',
  soulMd: '# Agent Soul\nPurpose and values...',
  identityMd: '# Agent Identity\nCapabilities...',
  modelConfig: {
    modelName: 'claude-opus-4-6',
    modelVersion: '1.0.0',
    provider: 'anthropic',
    capabilities: ['text-generation', 'tool-use'],
  },
});

console.log('Agent fingerprint:', agent.fingerprint);

// Get reputation
const reputation = await client.getReputation(agent.fingerprint);
console.log('Score:', reputation.decayed);
```

---

## Step 11: Set Up the Python SDK (Optional)

```bash
cd packages/sdk-python

# Create virtual environment
python3 -m venv .venv
source .venv/bin/activate

# Install SDK with dev dependencies
pip install -e ".[dev]"

# Run tests
pytest tests/ -v
```

Usage:

```python
import asyncio
from aip_sdk import AIPClient

async def main():
    client = AIPClient.create(
        api_key="your-api-key",
        api_url="http://localhost:3001",
    )

    agent = await client.get_agent("0x1234...")
    print(f"Agent state: {agent.state}")

    reputation = await client.get_reputation("0x1234...")
    print(f"Score: {reputation.decayed}")

asyncio.run(main())
```

---

## Step 12: Set Up the Flutter/Dart SDK (Optional)

```bash
cd packages/sdk-flutter

# Get dependencies
dart pub get

# Run tests (39 tests)
dart test
```

Usage:

```dart
import 'package:aip_sdk/aip_sdk.dart';

final client = AIPClient.create(AIPConfig(
  apiKey: 'your-api-key',
  apiUrl: 'http://localhost:3001',
));

final agent = await client.getAgent('0x1234...');
print('Agent state: ${agent.state}');
```

---

## Build Everything at Once

Use Turborepo to build the entire monorepo in parallel:

```bash
# Build all packages (respects dependency graph)
pnpm build

# Run all type checks
pnpm typecheck

# Run all linters
pnpm lint

# Format code
pnpm format
```

---

## Stopping Services

```bash
# Stop Docker services
docker compose -f docker/docker-compose.yml down

# Stop with volume cleanup (deletes all data)
docker compose -f docker/docker-compose.yml down -v
```

---

## Troubleshooting

### `forge` command not found
Foundry installs to `~/.foundry/bin/`. Add it to your PATH:
```bash
export PATH="$HOME/.foundry/bin:$PATH"
```

### Port conflicts
Default ports: API = `3001`, Explorer = `3000`, Postgres = `5432`, Redis = `6379`, IPFS = `5001`/`8080`. Change them in `.env` and `docker-compose.yml` if needed.

### Build errors in `@aip/shared`
Always build shared first — other packages depend on its compiled output:
```bash
pnpm --filter @aip/shared build
```

### `SUPABASE_SERVICE_KEY` required
The API requires a Supabase service key for database access. For local development, set up [Supabase locally](https://supabase.com/docs/guides/self-hosting) or use a free Supabase cloud project.

### Python SDK install fails with "editable mode" error
Upgrade pip: `pip install --upgrade pip` — hatchling requires pip >= 22 for editable installs.

---

## Step 12: Agent Skills (Optional)

AIP ships as a native agent skill for Claude, OpenClaw, and OpenAI Codex. These let any AI agent use AIP tools (register, authenticate, reputation, trust graphs, signing) directly within its platform.

### Build Agent Skill Packages

```bash
# Build the dependency chain
pnpm --filter @aip/shared build
pnpm --filter @aip/sdk build
pnpm --filter @aip/agent-core build

# Build all three platform adapters
pnpm --filter @aip/mcp-server build
pnpm --filter @aip/openclaw-plugin build
pnpm --filter @aip/codex-adapter build
```

### Claude (MCP Server)

Add to your Claude Code settings (`~/.claude/settings.json`) or Claude Desktop config:

```json
{
  "mcpServers": {
    "aip": {
      "command": "npx",
      "args": ["-y", "@aip/mcp-server"],
      "env": {
        "AIP_API_URL": "http://localhost:3001",
        "AIP_API_KEY": "your-api-key"
      }
    }
  }
}
```

Claude can now use 10 AIP tools (`aip_register`, `aip_identity`, `aip_reputation`, etc.), browse agent resources (`aip://agents/{fingerprint}`), and run pre-built prompts (`verify-agent`, `assess-trust`, `register-self`).

### OpenClaw (Plugin)

Add to your OpenClaw config (`~/.openclaw/openclaw.json`):

```json
{
  "plugins": {
    "entries": {
      "@aip/openclaw-plugin": {
        "enabled": true,
        "config": {
          "apiUrl": "http://localhost:3001",
          "apiKey": "your-api-key",
          "selfFingerprint": "0xYOUR_FINGERPRINT",
          "autoVerify": true
        }
      }
    }
  }
}
```

Features beyond tools:
- **Auto-Verify Hook** — automatically checks agent identity before cross-agent tool calls
- **Reputation Monitor** — background service warns on score decay
- **Identity Context** — injects agent identity into every conversation
- **CLI** — `aip status`, `aip whoami`, `aip lookup <fingerprint>`

### OpenAI Codex (Assistants API)

```typescript
import OpenAI from 'openai';
import { allFunctions, AIPFunctionExecutor, createAIPAssistant } from '@aip/codex-adapter';

const openai = new OpenAI();
const executor = new AIPFunctionExecutor({
  apiKey: process.env.AIP_API_KEY!,
  apiUrl: 'http://localhost:3001',
});

// Create an assistant with all 10 AIP tools
const assistant = await createAIPAssistant(openai);

// In your run loop, handle function calls:
const output = await executor.execute(
  toolCall.function.name,
  toolCall.function.arguments,
);
```

For detailed architecture of each adapter, see [ARCHITECTURE.md](ARCHITECTURE.md#agent-skills-architecture).

### OpenClaw Skill (Shell-Based — No SDK Required)

The simplest way to give an OpenClaw agent AIP identity. Copy the skill directory and run the scripts:

```bash
# Register your agent (auto-detects OpenClaw device identity)
bash packages/openclaw-skill/skill/scripts/register.sh

# Check your identity + hierarchy + reputation
bash packages/openclaw-skill/skill/scripts/check_identity.sh
```

The registration script will:
1. Auto-detect your OpenClaw device identity from `~/.openclaw/identity/device.json`
2. Extract your wallet address from your `did:ethr` DID
3. Mint a soulbound NFT to your operator wallet via `createAgentFor`
4. Create `OWNED_BY` edge linking your agent to `did:device:{deviceId}`
5. Optionally create `SPAWNED_BY` edge if you specify a parent agent fingerprint

**Registering a sub-agent hierarchy:**

```bash
# 1. Register root agent (no parent)
bash packages/openclaw-skill/skill/scripts/register.sh
# → Fingerprint: 0x77cd...

# 2. Register sub-agent with parent
bash packages/openclaw-skill/skill/scripts/register.sh
# When prompted: "Parent agent fingerprint" → enter 0x77cd...
# → Creates SPAWNED_BY edge: sub-agent → master agent
```

---

## Step 13: On-Chain Registration (Base Sepolia)

The API server can mint soulbound NFTs on Base Sepolia when properly configured:

```env
# Required in .env for on-chain registration
CHAIN_ID=84532
RPC_URL=https://sepolia.base.org
DEPLOYER_PRIVATE_KEY=your_private_key_here
```

When these are set, `POST /v1/agents` will:
1. Compute fingerprint hashes
2. Upload metadata to IPFS
3. Call `AgentRegistry.createAgentFor()` on Base Sepolia
4. Parse the `AgentCreated` event from the transaction receipt
5. Store the agent with on-chain data (tokenId, TBA address, createdAt)
6. Create hierarchy edges in the trust graph

If `DEPLOYER_PRIVATE_KEY` is not set, agents are created off-chain only (database + IPFS).
