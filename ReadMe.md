<p align="center">
  <img src="https://i.imgur.com/c0wpi4v.jpeg" alt="AIP — Agent Identity Protocol" width="100%" />
</p>

<h1 align="center">Agent Identity Protocol</h1>

<p align="center">
  <strong>Universal Decentralized Identity Layer for AI Agents</strong>
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#packages">Packages</a> •
  <a href="#smart-contracts">Smart Contracts</a> •
  <a href="#sdks">SDKs</a> •
  <a href="#agent-skills">Agent Skills</a> •
  <a href="#explorer">Explorer</a> •
  <a href="#documentation">Docs</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-0.1.0-blue" alt="Version" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="License" />
  <img src="https://img.shields.io/badge/solidity-0.8.24-363636" alt="Solidity" />
  <img src="https://img.shields.io/badge/node-%3E%3D20.0.0-339933" alt="Node" />
  <img src="https://img.shields.io/badge/pnpm-9.12.3-f69220" alt="pnpm" />
  <img src="https://img.shields.io/badge/network-Arbitrum-28a0f0" alt="Arbitrum" />
  <img src="https://img.shields.io/badge/testnet-Base_Sepolia-0052ff" alt="Base Sepolia" />
</p>

---

## What is AIP?

AIP gives every AI agent a **unique, verifiable, on-chain identity** — a soulbound NFT with a deterministic fingerprint, a reputation score, and a token-bound wallet. No single entity controls agent identity. Agents prove who they are, build reputation through interactions, and authenticate across platforms using an open, permissionless protocol.

### Core Principles

- **Soulbound Identity** — Non-transferable ERC-721 tokens permanently bind an agent to its on-chain identity
- **Deterministic Fingerprinting** — `keccak256(soulHash, identityHash, modelConfig, ownerDID, timestamp, salt)` produces a unique, reproducible fingerprint for every agent
- **Know Your Agent (KYA)** — A 6-metric weighted reputation system with exponential decay, replacing blind trust with verifiable track records
- **Trust Graphs** — Agents form networks of trust. BFS pathfinding computes trust scores with 0.8 decay per hop across up to 5 hops
- **Agent Wallets** — ERC-6551 Token Bound Accounts give each agent its own on-chain wallet, derived deterministically from its NFT
- **Operator-Custody Model** — Human operators own the NFT/TBA; agents authenticate via API key + MPC signing, never holding private keys directly
- **Agent Hierarchy** — Parent/child agent relationships via `SPAWNED_BY` edges, device binding via `OWNED_BY` edges to `did:device` identifiers
- **Sign-In With Agent (SIWA)** — An authentication protocol extending EIP-4361, letting agents prove identity across any platform

---

## Architecture

AIP is composed of **8 core subsystems** implemented across **14 packages** in a pnpm monorepo:

```
                    ┌─────────────────────────────────────────┐
                    │           Explorer Dashboard            │
                    │         (Next.js 14 App Router)         │
                    └──────────────────┬──────────────────────┘
                                       │
                    ┌──────────────────▼──────────────────────┐
                    │              REST API                    │
                    │           (Fastify v5)                   │
                    │                                          │
                    │  ┌─────────┐ ┌──────────┐ ┌──────────┐ │
                    │  │  SIWA   │ │Reputation│ │  Graph   │ │
                    │  │  Auth   │ │  Service │ │ Service  │ │
                    │  └────┬────┘ └────┬─────┘ └────┬─────┘ │
                    │       │           │            │        │
                    │  ┌────▼────┐ ┌────▼─────┐ ┌───▼─────┐ │
                    │  │  MPC    │ │   KYC    │ │Lifecycle│ │
                    │  │Signing  │ │ Service  │ │ Service │ │
                    │  └─────────┘ └──────────┘ └─────────┘ │
                    └──────────┬──────────┬──────────────────┘
                               │          │
              ┌────────────────▼──┐  ┌────▼─────────────────┐
              │   PostgreSQL 15   │  │   Arbitrum (EVM)      │
              │   + Redis 7       │  │   5 Smart Contracts   │
              │   + IPFS (Pinata) │  │   + ERC-6551 TBAs     │
              └───────────────────┘  └───────────┬───────────┘
                                                 │
                                     ┌───────────▼───────────┐
                                     │   The Graph Subgraph  │
                                     │   (Event Indexing)     │
                                     └───────────────────────┘
```

### The 7 Subsystems

| # | Subsystem | What It Does |
|---|-----------|-------------|
| 1 | **Fingerprint Engine** | Computes a unique `keccak256` hash from 6 agent attributes |
| 2 | **Identity Layer** | Soulbound ERC-721 NFTs with DID resolution and ERC-6551 wallets |
| 3 | **Key Management** | Lit Protocol MPC for threshold signing — no single point of key compromise |
| 4 | **Agent Graph** | Weighted trust graph with BFS pathfinding and 0.8 decay per hop |
| 5 | **Reputation (KYA)** | 6-metric scoring (0–1000) with exponential time decay |
| 6 | **Lifecycle** | 4-state machine (Active → Inactive → Suspended → Dead) with role-gated transitions |
| 7 | **SIWA Auth** | Sign-In With Agent — challenge/verify flow with Redis-backed nonces and sessions |
| 8 | **Agent Hierarchy** | Parent/child relationships via trust graph edges (SPAWNED_BY, OWNED_BY) with device identity binding |

---

## Packages

```
aip/
├── packages/
│   ├── shared/          @aip/shared          Types, constants, DID utils, error codes
│   ├── contracts/       Foundry              5 Solidity contracts (89 tests)
│   ├── api/             @aip/api             Fastify v5 REST API
│   ├── sdk-ts/          @aip/sdk             TypeScript SDK (ESM + CJS)
│   ├── sdk-python/      aip-sdk              Python SDK (async, pydantic v2)
│   ├── sdk-flutter/     aip_sdk              Dart/Flutter SDK
│   ├── subgraph/        The Graph            On-chain event indexing
│   ├── explorer/        @aip/explorer        Next.js 14 dashboard
│   ├── agent-core/      @aip/agent-core      Shared tool handlers for agent skills
│   ├── mcp-server/      @aip/mcp-server      Claude MCP server
│   ├── openclaw-plugin/ @aip/openclaw-plugin OpenClaw plugin
│   ├── codex-adapter/   @aip/codex-adapter   OpenAI Codex adapter
│   └── openclaw-skill/  AIP OpenClaw Skill   Shell-based agent skill (SKILL.md + scripts)
├── docker/                                   Docker Compose infrastructure
├── docs/                                     Architecture & getting started
└── .github/workflows/                        CI/CD pipeline
```

### Build Dependency Graph

```
@aip/shared ──┬──► @aip/api
              ├──► @aip/sdk ──► @aip/agent-core ──┬──► @aip/mcp-server
              ├──► @aip/explorer                   ├──► @aip/openclaw-plugin
              └──► subgraph                        └──► @aip/codex-adapter

contracts     (Foundry — independent build)
sdk-python    (independent — mirrors shared types)
sdk-flutter   (independent — mirrors shared types)
```

Turborepo orchestrates parallel builds. `@aip/shared` is always built first via `dependsOn: ["^build"]`.

---

## Quick Start

### Prerequisites

| Tool | Version | Install |
|------|---------|---------|
| Node.js | ≥ 20.0.0 | [nodejs.org](https://nodejs.org) |
| pnpm | 9.12.3 | `npm i -g pnpm@9.12.3` |
| Foundry | Latest | `curl -L https://foundry.paradigm.xyz \| bash && foundryup` |
| Docker | Latest | [docker.com](https://docker.com) |
| Python | ≥ 3.10 | *(optional, for Python SDK)* |
| Dart | ≥ 3.0 | *(optional, for Flutter SDK)* |

### 1. Clone & Install

```bash
git clone https://github.com/your-org/aip.git
cd aip
pnpm install
```

### 2. Environment Setup

```bash
cp .env.example .env
```

Edit `.env` with your values:

```env
# Blockchain
CHAIN_ID=421614
RPC_URL=https://sepolia-rollup.arbitrum.io/rpc
DEPLOYER_PRIVATE_KEY=0x...

# Supabase (local)
SUPABASE_URL=http://localhost:54321
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_KEY=your-service-key

# Redis
REDIS_URL=redis://localhost:6379

# IPFS
PINATA_API_KEY=your-key
PINATA_SECRET_KEY=your-secret

# API
API_PORT=3001
API_HOST=0.0.0.0
```

### 3. Start Infrastructure

```bash
docker compose -f docker/docker-compose.yml up -d
```

This starts **PostgreSQL 15** (port 5432), **Redis 7** (port 6379), and **IPFS Kubo** (port 5001).

### 4. Run Database Migrations

```bash
cd packages/api
for f in migrations/*.sql; do
  psql "postgresql://aip:aip_dev_password@localhost:5432/aip" -f "$f"
done
```

### 5. Build & Deploy

```bash
# Build all packages
pnpm build

# Compile contracts
cd packages/contracts
forge build

# Deploy to local Anvil
anvil &
forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast

# Start the API
cd ../api
pnpm dev

# Start the Explorer (new terminal)
cd ../explorer
pnpm dev
```

The API runs on `http://localhost:3001` and the Explorer on `http://localhost:3000`.

> For the full 12-step setup guide with troubleshooting, see **[docs/GETTING_STARTED.md](docs/GETTING_STARTED.md)**.

---

## Smart Contracts

Five Solidity contracts deployed on **Arbitrum** (Sepolia testnet / One mainnet) and **Base Sepolia** (testnet):

| Contract | Inherits | Purpose |
|----------|----------|---------|
| `AgentRegistry` | SoulboundERC721, AccessControl, Pausable | Agent creation (`createAgent`, `createAgentFor`), soulbound minting, ERC-6551 TBA creation |
| `AgentIdentity` | AccessControl | Fingerprint storage, DID resolution, TBA mapping |
| `AgentLifecycle` | AccessControl | 4-state machine with dispute resolution (72h review, 7d appeal) |
| `AgentReputation` | AccessControl | KYA scoring with 6 weighted metrics and exponential decay |
| `AgentActivity` | AccessControl | Interaction logging, authentication events, and agent spawning (`logSpawning`) |

### Supporting Libraries

| Library / Extension | Purpose |
|---------------------|---------|
| `FingerprintLib` | Deterministic `keccak256` fingerprint computation |
| `SoulboundERC721` | Transfer restriction — blocks all transfers except mint and governance |
| `DIDValidator` | Validates `did:ethr:0x...` and `did:key:z...` formats |
| `ReputationMath` | Gas-efficient piecewise exponential decay lookup table |

### Access Control Roles

```
DEFAULT_ADMIN_ROLE ─── TimelockController (48h delay on mainnet)
REGISTRY_ROLE      ─── AgentRegistry ↔ AgentIdentity cross-contract calls
LIFECYCLE_ROLE     ─── AgentLifecycle state transitions
REPUTATION_ROLE    ─── AgentReputation score updates
GOVERNANCE_ROLE    ─── Emergency soulbound transfers
ORACLE_ROLE        ─── External reputation data feeds
```

### Testing

```bash
cd packages/contracts
forge test -vvv          # Run all 89 tests
forge snapshot --check   # Gas snapshot comparison
```

---

## API

**Fastify v5** REST API with 14 endpoints across 4 resource groups:

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/v1/agents` | Create a new agent |
| `GET` | `/v1/agents/:fingerprint` | Get agent by fingerprint |
| `GET` | `/v1/agents/:fingerprint/reputation` | Get reputation score breakdown |
| `GET` | `/v1/agents/:fingerprint/activity` | Paginated activity log |
| `PATCH` | `/v1/agents/:fingerprint/state` | Transition agent lifecycle state |
| `POST` | `/v1/agents/:fingerprint/sign` | MPC sign a message |
| `POST` | `/v1/agents/:fingerprint/send-tx` | MPC sign and send a transaction |
| `GET` | `/v1/agents/:fingerprint/kyc` | Get KYC verification status |
| `POST` | `/v1/agents/:fingerprint/kyc` | Submit KYC verification |
| `POST` | `/v1/auth/siwa/challenge` | Request a SIWA challenge nonce |
| `POST` | `/v1/auth/siwa/verify` | Verify signed SIWA challenge |
| `GET` | `/v1/graph/:fingerprint/connections` | Get trust graph connections |
| `GET` | `/v1/graph/trust-path` | Compute trust path between agents |
| `GET` | `/health` | Health check |

### Security

- **Rate limiting** — 100 req/min per IP (Redis-backed)
- **HSTS** — `Strict-Transport-Security: max-age=31536000`
- **Headers** — X-Frame-Options DENY, X-Content-Type-Options nosniff
- **API keys** — SHA-256 hashed, scoped, with expiration
- **Request tracing** — UUID per request via `X-Request-ID`

### Background Workers

| Worker | Interval | Purpose |
|--------|----------|---------|
| `InactivityChecker` | 6 hours | Deactivates agents with no interactions for 90 days |
| `ReputationAggregator` | 1 hour | Batch recomputes composite scores with decay |

---

## SDKs

Three SDKs with feature parity — use the one that fits your stack:

### TypeScript

```bash
pnpm add @aip/sdk
```

```typescript
import { AIPClient } from '@aip/sdk';

const client = new AIPClient({
  apiUrl: 'https://api.aip.protocol',
  chainRpcUrl: 'https://arb1.arbitrum.io/rpc',
});

// Create an agent
const agent = await client.agents.create({
  ownerDID: 'did:ethr:0x1234...',
  soulMd: '# My Agent\nAn autonomous trading agent...',
  identityMd: '## Capabilities\n- Portfolio management...',
  modelConfig: { name: 'gpt-4', version: '2024-01', provider: 'openai' },
});

// Check reputation
const reputation = await client.reputation.getScore(agent.fingerprint);
console.log(`Score: ${reputation.compositeScore}/1000`);

// SIWA authentication
const challenge = await client.auth.requestChallenge(agent.fingerprint);
const session = await client.auth.verify(challenge.nonce, signature);
```

### Python

```bash
pip install aip-sdk
```

```python
from aip_sdk import AIPClient

client = AIPClient(api_url="https://api.aip.protocol")

# Create an agent
agent = await client.agents.create(
    owner_did="did:ethr:0x1234...",
    soul_md="# My Agent",
    identity_md="## Capabilities",
    model_config={"name": "gpt-4", "version": "2024-01", "provider": "openai"},
)

# Query trust path
path = await client.graph.trust_path(from_fp=agent_a.fingerprint, to_fp=agent_b.fingerprint)
print(f"Trust score: {path.score}, Hops: {path.hop_count}")
```

### Flutter / Dart

```yaml
# pubspec.yaml
dependencies:
  aip_sdk: ^0.1.0
```

```dart
import 'package:aip_sdk/aip_sdk.dart';

final client = AIPClient(apiUrl: 'https://api.aip.protocol');

// Compute fingerprint client-side
final fingerprint = FingerprintService.computeFingerprint(
  soulHash: soulHash,
  identityHash: identityHash,
  modelConfig: modelConfigHash,
  ownerDID: 'did:ethr:0x1234...',
);

// Get agent
final agent = await client.agents.get(fingerprint);
```

---

## Agent Hierarchy

AIP supports hierarchical agent relationships through the trust graph, enabling multi-agent systems where a master agent spawns task-specific sub-agents.

### Concepts

| Concept | Description |
|---------|-------------|
| **Root Agent** | Registered directly by a human operator. Linked to `did:ethr` and optionally a `did:device`. |
| **Sub-Agent** | Created with a `parentFingerprint`, producing a `SPAWNED_BY` edge to the parent. |
| **Device Binding** | When `deviceId` is provided, an `OWNED_BY` edge links the agent to `did:device:{deviceId}`. |
| **Operator Custody** | The operator's wallet owns the soulbound NFT and TBA. Agents use API key + MPC — never hold private keys. |

### On-Chain Registration Flow

```
AgentService.createAgent()
  → computeHashes(soulMd, identityMd, modelConfig)
  → uploadMetadata(IPFS via Pinata)
  → simulateContract(AgentRegistry.createAgentFor)
  → writeContract(mint soulbound NFT to operator)
  → parseEventLogs(AgentCreated event)
  → storeAgent(Supabase)
  → createGraphEdges(SPAWNED_BY + OWNED_BY)
```

### Contract Addresses (Base Sepolia — Chain 84532)

| Contract | Address |
|----------|---------|
| AgentRegistry | `0x1fa22f9F6EFaF2F845B30F05a79b8f6Dd3d85F4A` |
| AgentIdentity | `0xA4183A2501df697D7D8E0c36BaCdfD4EE9fc0C58` |
| AgentLifecycle | `0x478398A5897e5b7C08B1f0514C65dfc48F161908` |
| AgentReputation | `0xb5dEE24bcb0A1012d64EEb744d0CCd4CbF59AEf6` |
| AgentActivity | `0x000775f8dc336F2A3931254BD428C35c3B5bA5BC` |

### DID Utilities

The `@aip/shared` package exports pure-TypeScript DID conversion functions (no Node.js Buffer dependency):

```typescript
import { ed25519PublicKeyToDIDKey, deviceIdToDID, didEthrToAddress } from '@aip/shared';

// Ed25519 public key → did:key:z6Mk...
const didKey = ed25519PublicKeyToDIDKey(publicKeyBytes);

// Device SHA256 hash → did:device:{id}
const deviceDID = deviceIdToDID('3870cd87...');

// did:ethr:0x... → 0x address
const address = didEthrToAddress('did:ethr:0x138f...');
```

---

## Agent Skills

AIP ships as a **native agent skill** across three major AI platforms. Any AI agent can register identity, authenticate, build reputation, and traverse trust graphs without leaving its environment.

All three adapters wrap a shared core (`@aip/agent-core`) — 10 tool handlers with Zod validation and consistent output formatting.

### Claude (MCP Server)

Add one line to your Claude config:

```json
{
  "mcpServers": {
    "aip": {
      "command": "npx",
      "args": ["-y", "@aip/mcp-server"],
      "env": { "AIP_API_URL": "https://api.aip.protocol", "AIP_API_KEY": "sk-..." }
    }
  }
}
```

Provides **10 tools** + **3 browsable resources** (`aip://agents/{fp}`, `aip://reputation/{fp}`, `aip://graph/{fp}`) + **3 prompt workflows** (`verify-agent`, `assess-trust`, `register-self`).

### OpenClaw (Plugin)

```json
{
  "plugins": {
    "entries": {
      "@aip/openclaw-plugin": {
        "enabled": true,
        "config": {
          "apiUrl": "https://api.aip.protocol",
          "apiKey": "sk-...",
          "selfFingerprint": "0x...",
          "autoVerify": true
        }
      }
    }
  }
}
```

Beyond 10 tools, adds:
- **Auto-Verify Hook** — `before_tool_call` checks agent identity/reputation before cross-agent calls
- **Reputation Monitor** — background service warns on score decay (30-min interval)
- **Identity Context** — memory supplement injects agent identity into every turn
- **CLI** — `aip status`, `aip whoami`, `aip lookup <fingerprint>`

### OpenAI Codex (Assistants API)

```typescript
import { allFunctions, AIPFunctionExecutor, createAIPAssistant } from '@aip/codex-adapter';

// Create a pre-configured assistant with all 10 AIP tools
const assistant = await createAIPAssistant(openai);

// Execute function calls from the run loop
const executor = new AIPFunctionExecutor({ apiKey: 'sk-...', apiUrl: '...' });
const result = await executor.execute(toolCall.function.name, toolCall.function.arguments);
```

Also ships `generateOpenAPISpec()` and a `ai-plugin.json` ChatGPT plugin manifest.

### OpenClaw (Skill — Shell-Based)

A lightweight, shell-based skill that works without any SDK installation. Drop the `openclaw-skill/skill/` directory into your OpenClaw skills folder.

```bash
# Register an agent (interactive — auto-detects device identity)
bash {baseDir}/scripts/register.sh

# Check your on-chain identity + hierarchy + reputation
bash {baseDir}/scripts/check_identity.sh

# Universal CLI (11 commands)
bash {baseDir}/scripts/api.sh reputation <fingerprint>
bash {baseDir}/scripts/api.sh interact <from> <to> <type>
```

Features:
- **Auto-detects OpenClaw device identity** from `~/.openclaw/identity/device.json`
- **Auto-extracts wallet address** from `did:ethr` DIDs for NFT minting
- **Hierarchy support** — register root agents and sub-agents with `parentFingerprint`
- **Identity check** shows parent, children, device binding, and reputation breakdown

---

## Explorer

A **Next.js 14** dashboard for exploring agent identities, reputation scores, and trust graphs.

### Pages

| Route | Description |
|-------|-------------|
| `/` | Home — search agents, protocol overview |
| `/agents/[fingerprint]` | Agent profile — identity, reputation breakdown, graph, activity |
| `/graph` | Trust graph explorer — interactive 2D force graph with depth control |
| `/dashboard` | Agent lookup with detail grid and reputation gauge |
| `/create` | 3-step agent creation wizard |

### Tech Stack

- **React 18** + **Next.js 14** App Router
- **Tailwind CSS** — dark theme with custom design system
- **TanStack Query** — server state with 30s stale time
- **Zustand** — lightweight global state
- **react-force-graph-2d** — interactive trust graph visualization
- **Lucide** — icon system

```bash
cd packages/explorer
pnpm dev   # → http://localhost:3000
```

---

## Database

**PostgreSQL 15** with 6 core tables, all with Row Level Security enabled:

```
┌─────────────┐     ┌──────────────────┐     ┌─────────────┐
│   agents    │────►│  interactions    │◄────│   agents    │
│             │     │  (from → to)     │     │  (target)   │
│ fingerprint │     └──────────────────┘     └─────────────┘
│ owner_did   │
│ state       │     ┌──────────────────┐
│ reputation  │────►│ agent_reputation │
│ metadata    │     │ 6 metrics +      │
└──────┬──────┘     │ composite_score  │
       │            └──────────────────┘
       │
       │            ┌──────────────────┐
       └───────────►│   agent_kyc      │
                    │ level 0-3        │
                    │ status, expiry   │
                    └──────────────────┘

┌─────────────┐     ┌──────────────────┐
│ graph_edges │     │    api_keys      │
│ from → to   │     │ key_hash (SHA)   │
│ weight      │     │ scopes, expiry   │
└─────────────┘     └──────────────────┘
```

Migrations are in `packages/api/migrations/` (001 through 006).

---

## Subgraph

[The Graph](https://thegraph.com) subgraph indexes on-chain events for fast querying:

**Indexed Entities:**
- `Agent` — creation, metadata, state
- `Interaction` — agent-to-agent events
- `StateTransition` — lifecycle changes
- `ScoreUpdate` — reputation mutations
- `Authentication` — SIWA events
- `Dispute` — dispute/appeal records

**Network:** Arbitrum Sepolia (testnet) / Arbitrum One (mainnet)

```bash
cd packages/subgraph
graph codegen
graph build
graph deploy --node https://api.thegraph.com/deploy/ aip/subgraph
```

---

## Reputation System (KYA)

**Know Your Agent** — a composite score from 0 to 1000:

| Metric | Weight | Source |
|--------|--------|--------|
| Task Success Rate | 0.30 | Verified task completions |
| Trust Graph Score | 0.20 | Position in the trust network |
| Interaction Volume | 0.15 | Total interaction count |
| KYC Level | 0.15 | Off-chain verification (0/333/667/1000) |
| Age Factor | 0.10 | Time since creation |
| Fraud Absence | 0.10 | Clean dispute record |

**Decay:** `score × e^(-0.01 × days_inactive)` — inactive agents lose reputation over time. On-chain computation uses a gas-efficient piecewise lookup table.

---

## CI/CD

GitHub Actions pipeline with 4 parallel jobs:

```yaml
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│ lint & typecheck │  │  build explorer  │  │ build agent      │
│   (Node 20)      │  │   (Node 20)      │  │ skills (Node 20) │
└──────────────────┘  └──────────────────┘  └──────────────────┘

┌──────────────────┐  ┌──────────────────┐
│ test contracts   │  │  test packages   │
│   (Foundry)      │  │ (Node + PG + Redis)
│   89 tests       │  │                  │
└──────────────────┘  └──────────────────┘
```

Triggers on push/PR to `main` and `develop`.

---

## Mainnet Deployment

For production deployment on **Arbitrum One** (chain ID 42161):

```bash
cp .env.production.example .env.production

# Deploy with 48-hour TimelockController
forge script script/DeployMainnet.s.sol \
  --rpc-url https://arb1.arbitrum.io/rpc \
  --broadcast \
  --verify
```

The mainnet deployment script:
1. Deploys a `TimelockController` with 48-hour minimum delay
2. Deploys all 5 contracts
3. Grants inter-contract roles
4. Transfers `DEFAULT_ADMIN_ROLE` to the timelock
5. Deployer renounces all admin privileges

---

## Scripts

```bash
# Development
pnpm dev              # Start all dev servers
pnpm build            # Build all packages
pnpm test             # Run all test suites
pnpm lint             # Lint all packages
pnpm typecheck        # Type-check all packages
pnpm format           # Format with Prettier

# Contracts
forge build           # Compile Solidity
forge test -vvv       # Run contract tests
forge snapshot        # Gas snapshots

# Docker
docker compose -f docker/docker-compose.yml up -d     # Start infra
docker compose -f docker/docker-compose.yml down -v    # Tear down
```

---

## Documentation

| Document | Description |
|----------|-------------|
| [Getting Started](docs/GETTING_STARTED.md) | Full setup guide with troubleshooting and agent skills setup |
| [Architecture](docs/ARCHITECTURE.md) | Deep dive into all 7 subsystems, agent skills, contracts, API, and security model |
| [Agent Skills Plan](docs/IMPLEMENTATION_PLAN_AGENT_SKILLS.md) | Technical implementation plan for Claude MCP, OpenClaw, and Codex adapters |

---

## Toolchain

| Tool | Version | Purpose |
|------|---------|---------|
| pnpm | 9.12.3 | Monorepo package management |
| Turborepo | ^2.3.0 | Parallel builds and task caching |
| TypeScript | ^5.7.0 | Strict mode, ES2022 target |
| Foundry | nightly | Solidity compilation and testing |
| Fastify | ^5.0.0 | REST API framework |
| Next.js | 14.2 | Frontend framework (App Router) |
| Viem | ^2.21.0 | Ethereum interactions |
| The Graph | 1.0.0 | On-chain event indexing |
| Docker Compose | Latest | Local infrastructure |

---

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Install dependencies: `pnpm install`
4. Make your changes
5. Run tests: `pnpm test`
6. Run linting: `pnpm lint && pnpm typecheck`
7. Submit a pull request

---

## License

MIT — see individual package licenses for details.

---

<p align="center">
  <strong>Every AI Agent Deserves a Soul.</strong>
</p>
