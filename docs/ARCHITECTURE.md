# Architecture

Comprehensive architecture documentation for AIP (Agent Identity Protocol).

---

## Overview

AIP is a Universal Decentralized Identity Layer for AI Agents. It provides every AI agent with a unique, verifiable, on-chain identity — a soulbound NFT with a deterministic fingerprint, reputation score, and token-bound wallet.

The system comprises 8 core subsystems implemented across 14 packages in a pnpm monorepo, including native agent skill integrations for Claude, OpenClaw, and OpenAI Codex, and a shell-based OpenClaw skill.

---

## Monorepo Structure

```
aip/
├── packages/
│   ├── shared/          @aip/shared          — Types, constants, error codes
│   ├── contracts/       (Foundry)            — 5 Solidity smart contracts
│   ├── api/             @aip/api             — Fastify v5 REST API
│   ├── sdk-ts/          @aip/sdk             — TypeScript SDK
│   ├── sdk-python/      aip-sdk              — Python SDK
│   ├── sdk-flutter/     aip_sdk              — Dart/Flutter SDK
│   ├── subgraph/        (The Graph)          — On-chain event indexing
│   ├── explorer/        @aip/explorer        — Next.js 14 dashboard
│   ├── agent-core/      @aip/agent-core      — Shared tool handlers for agent skills
│   ├── mcp-server/      @aip/mcp-server      — Claude MCP server
│   ├── openclaw-plugin/ @aip/openclaw-plugin — OpenClaw plugin
│   ├── codex-adapter/   @aip/codex-adapter   — OpenAI Codex adapter
│   └── openclaw-skill/  (shell scripts)      — OpenClaw skill (SKILL.md + bash scripts)
├── docker/                                   — Docker Compose (Postgres, Redis, IPFS)
├── docs/                                     — Documentation
└── .github/workflows/                        — CI/CD pipeline
```

### Build Dependency Graph

```
@aip/shared ──┬──► @aip/api
              ├──► @aip/sdk ──► @aip/agent-core ──┬──► @aip/mcp-server
              ├──► @aip/explorer                   ├──► @aip/openclaw-plugin
              └──► subgraph                        └──► @aip/codex-adapter

contracts (Foundry, independent build)
sdk-python (independent, reads shared types)
sdk-flutter (independent, mirrors shared types)
```

Turborepo manages build ordering. `@aip/shared` is always built first via the `dependsOn: ["^build"]` pipeline.

### Toolchain

| Tool | Version | Purpose |
|------|---------|---------|
| pnpm | 9.12.3 | Package manager with strict hoisting |
| Turborepo | Latest | Parallel builds, task caching, dependency graph |
| TypeScript | 5.x | Strict mode, ES2022 target, bundler resolution |
| Foundry | Latest | Solidity compilation, testing, deployment |
| Docker Compose | Latest | Local infrastructure (Postgres, Redis, IPFS) |

---

## 1. Fingerprint Engine

Every AI agent gets a unique, deterministic fingerprint computed from its core attributes.

### On-Chain (FingerprintLib.sol)

```
fingerprint = keccak256(abi.encodePacked(
    soulHash,        // bytes32 — hash of the agent's soul document
    identityHash,    // bytes32 — hash of the agent's identity document
    modelConfig,     // bytes32 — hash of model configuration
    ownerDID,        // string  — DID of the agent's owner
    block.timestamp, // uint256 — creation timestamp
    salt             // bytes32 — random entropy
))
```

### Off-Chain (FingerprintService)

The API pre-computes component hashes using `viem/keccak256`:
- `computeSoulHash(markdown)` — normalizes whitespace, then keccak256
- `computeIdentityHash(markdown)` — same normalization
- `computeModelConfigHash(config)` — sorted JSON serialization, then keccak256
- `generateSalt()` — 32 bytes of `crypto.getRandomValues()`

All 3 SDKs (TypeScript, Python, Flutter) provide the same hash functions for client-side fingerprint pre-computation.

---

## 2. Identity Layer

### Smart Contracts

**AgentRegistry** (SoulboundERC721 → ERC721Enumerable)
- Entry point for agent creation
- Mints a soulbound (non-transferable) ERC-721 token per agent
- Computes fingerprint via FingerprintLib
- Creates a deterministic ERC-6551 Token Bound Account (TBA)
- `createAgent(soulHash, identityHash, modelConfig, ownerDID, salt, metadataURI)` — mints NFT to `msg.sender`
- `createAgentFor(recipient, soulHash, identityHash, modelConfig, ownerDID, salt, metadataURI)` — mints NFT to a specified `recipient` address (operator-custody model)
- `getAgent(fingerprint) → AgentData`
- `getAgentsByOwner(owner) → fingerprint[]`

**AgentIdentity**
- Stores fingerprint data and DID-to-agent mappings
- `storeFingerprint(fingerprint, soulHash, identityHash, modelConfig, ownerDID, metadataURI, tbaAddress)`
- `resolveDID(fingerprint) → ownerDID`
- `getTBA(fingerprint) → tbaAddress`

**SoulboundERC721** (Extension)
- Overrides OZ v5 `_update()` hook
- Blocks all transfers except: minting (`from == address(0)`) and governance transfers (`GOVERNANCE_ROLE`)
- Governance bypasses both transfer restriction AND approval check by passing `address(0)` as auth

### Storage Packing

```
slot 0: fingerprint       (bytes32)
slot 1: soulHash          (bytes32)
slot 2: identityHash      (bytes32)
slot 3: modelConfig       (bytes32)
slot 4: createdAt(uint64) + state(uint8) + tbaAddress(address) = 29 bytes packed
slot 5: ownerDID          (string, dynamic)
slot 6: metadataURI       (string, dynamic)
```

### ERC-6551 Token Bound Accounts

Each agent NFT gets a deterministic Token Bound Account via the canonical ERC-6551 registry at `0x000000006551c19487814612e58FE06813775758`. The TBA address is computed at creation time using `CREATE2` and stored on-chain.

### DID Validation (DIDValidator.sol)

Supports three DID methods:
- `did:ethr:0x...` — Ethereum address-based
- `did:key:z...` — Public key-based (Ed25519)
- `did:device:{id}` — OpenClaw device identity (SHA256 of Ed25519 public key)

---

## 3. Key Management (MPC)

### Architecture

```
SDK (signMessage/sendTransaction)
  → API (POST /v1/agents/:fingerprint/sign)
    → MpcService
      → Lit Protocol PKP (production)
      → Local key simulation (development)
```

**MpcService** adapts to the configured Lit Protocol network:
- `datil-dev` / `localhost` → Dev mode with deterministic key simulation
- `datil` → Production Lit Protocol integration with threshold signing

### API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/v1/agents/:fingerprint/sign` | Sign a message with agent's MPC key |
| POST | `/v1/agents/:fingerprint/send-tx` | Sign and submit a transaction |

---

## 4. Agent Graph

### Trust Graph Model

Agents are nodes. Interactions create weighted, directed edges. The graph is materialized in the `graph_edges` Postgres table and cached in Redis.

```
GraphService
├── getConnections(fingerprint, depth)  — Depth-limited traversal (max depth: 3)
├── computeTrustPath(from, to)          — BFS shortest path with decay
└── logInteraction(from, to, type)      — Upsert edge, increment weight
```

### Trust Path Algorithm

BFS with multiplicative trust decay:

```
score = 1.0
for each hop:
    score *= edge_weight * TRUST_PATH_DECAY_FACTOR (0.8)
```

Maximum hops: `MAX_TRUST_PATH_HOPS = 5`

### Caching

- Graph connections: 120-second TTL
- Cache invalidated on new interactions

### Database Schema (graph_edges)

```sql
from_node   TEXT NOT NULL
to_node     TEXT NOT NULL
edge_type   TEXT NOT NULL       -- e.g., 'INTERACTED_WITH'
weight      REAL DEFAULT 1.0   -- increments with each interaction
UNIQUE(from_node, to_node, edge_type)
```

### Agent Hierarchy

The graph supports hierarchical agent relationships through two dedicated edge types:

| Edge Type | Direction | Semantics |
|-----------|-----------|-----------|
| `SPAWNED_BY` | child → parent | Links a sub-agent to the master agent that spawned it |
| `OWNED_BY` | agent → device/owner | Links an agent to its controlling device (`did:device:{id}`) or owner DID |

**Hierarchy is created automatically during `AgentService.createAgent()`:**
- If `parentFingerprint` is provided → creates `SPAWNED_BY` edge
- If `deviceId` is provided → creates `OWNED_BY` edge to `did:device:{deviceId}`
- If no `deviceId` but has `ownerDID` → creates `OWNED_BY` edge to `ownerDID`

**On-chain:** `AgentActivity.logSpawning(parentAgent, childAgent, configHash)` emits an `AgentSpawned` event for subgraph indexing.

**Query methods:**
```
GraphService
├── logSpawning(childFp, parentFp, metadata)    — Create SPAWNED_BY edge
├── logOwnership(agentFp, ownerNode, metadata)  — Create OWNED_BY edge
├── getSpawnedAgents(parentFp)                  — Get all children
├── getParentAgent(childFp)                     — Get parent
└── getAgentsByDeviceDID(deviceDID)             — Get all agents on a device
```

### Operator-Custody Model

AI agents should never hold private keys (prompt injection risk). AIP uses an operator-custody model:

1. **Human operator** holds the wallet private key and controls the soulbound NFT + TBA
2. **`createAgentFor(recipient, ...)`** mints the NFT directly to the operator's address
3. **Agent authenticates** via API key (stored at `~/.config/aip/credentials.json`)
4. **Agent signs** via MPC (Lit Protocol) — threshold signing with no single key exposure

### DID Utilities (`@aip/shared/utils/did`)

Pure TypeScript functions for DID conversion (browser-compatible, no Node.js Buffer):

| Function | Input | Output |
|----------|-------|--------|
| `ed25519PublicKeyToDIDKey(bytes)` | 32-byte Ed25519 public key | `did:key:z6Mk...` |
| `pemToDIDKey(pem)` | SPKI PEM string | `did:key:z6Mk...` |
| `deviceIdToDID(id)` | SHA256 hex string | `did:device:{id}` |
| `didEthrToAddress(did)` | `did:ethr:0x...` | `0x...` address |

---

## 5. Reputation System (KYA — Know Your Agent)

### Scoring Model

Each agent has a 0-1000 composite score computed from 6 weighted metrics:

| Metric | Weight | Description |
|--------|--------|-------------|
| `taskSuccess` | 0.30 | Task completion and quality |
| `interactionVolume` | 0.15 | Number of interactions |
| `trustGraphScore` | 0.20 | Position in trust graph |
| `ageFactor` | 0.10 | Age and longevity |
| `kycLevel` | 0.15 | Verification level (0-3) |
| `fraudAbsence` | 0.10 | Absence of fraud reports |

### Exponential Decay

Inactive agents see their scores decay over time:

```
decayed_score = raw_score * e^(-0.01 * days_inactive)
```

On-chain (`ReputationMath.sol`): Uses a piecewise linear interpolation lookup table for gas efficiency (<5K gas per computation).

Off-chain (`ReputationService`): Uses `Math.exp(-DECAY_LAMBDA * daysInactive)`.

### KYC Integration

4 verification levels mapped to the `kycLevel` metric:

| Level | Label | Metric Score |
|-------|-------|-------------|
| 0 | None | 0 |
| 1 | Basic | 333 |
| 2 | Enhanced | 667 |
| 3 | Institutional | 1000 |

### Workers

- **ReputationAggregator** — Runs hourly, recomputes composite scores for all agents, applies decay, syncs to `agents.reputation_score`
- **InactivityChecker** — Runs every 6 hours, deactivates agents idle > 90 days

---

## 6. Lifecycle Management

### State Machine

```
     ┌─────────────────────────────────────┐
     │                                     │
  ┌──▼──┐    deactivate    ┌──────────┐   │ reactivate
  │Active├────────────────►│ Inactive  ├───┘
  └──┬───┘                 └────┬──────┘
     │ suspend                  │ suspend
     ▼                          ▼
  ┌──────────┐           ┌──────────┐
  │Suspended │           │Suspended │
  └────┬─────┘           └────┬─────┘
       │ kill                  │ kill
       ▼                      ▼
  ┌──────┐               ┌──────┐
  │ Dead │               │ Dead │
  └──────┘               └──────┘
```

| State | Value | Description |
|-------|-------|-------------|
| Active | 0 | Normal operating state |
| Inactive | 1 | Idle for > 90 days, auto-deactivated |
| Suspended | 2 | Suspended due to dispute or policy violation |
| Dead | 3 | Permanently terminated |

### Role-Gated Transitions (AgentLifecycle.sol)

| Transition | Who Can Trigger |
|------------|-----------------|
| Active → Inactive | `KEEPER_ROLE` (automated) |
| Inactive → Active | Agent owner only |
| Any → Suspended | `GUARDIAN_ROLE` |
| Suspended → Dead | `GUARDIAN_ROLE` |
| Dispute filing | Any agent |
| Dispute resolution | `GUARDIAN_ROLE` |

### Constants

```
INACTIVITY_THRESHOLD_DAYS      = 90
DISPUTE_REVIEW_PERIOD_HOURS    = 72
APPEAL_WINDOW_DAYS             = 7
SESSION_KEY_LIFETIME_HOURS     = 24
SIWA_CHALLENGE_EXPIRY_MINUTES  = 5
```

---

## 7. Authentication (SIWA — Sign-In With Agent)

### Protocol Flow

```
Client                         API                          Redis
  │                              │                             │
  ├──POST /auth/siwa/challenge──►│                             │
  │   {domain, agentDID, caps}   ├──create nonce (5-min TTL)──►│
  │                              │                             │
  │◄─── {challenge, message} ────┤                             │
  │                              │                             │
  │── sign(message) locally ──── │                             │
  │                              │                             │
  ├──POST /auth/siwa/verify ────►│                             │
  │  {message, signature, nonce} ├──consume nonce (atomic) ───►│
  │                              ├──verify signature            │
  │                              ├──create session (1h TTL) ──►│
  │◄─── {sessionId, agentDID} ──┤                             │
```

### SIWA Message Format

```
{domain} wants you to sign in with your Agent Identity.

Agent DID: {agentDID}
URI: https://{domain}
Version: 1
Chain ID: {chainId}
Nonce: {nonce}
Issued At: {issuedAt}
Expiration Time: {expirationTime}
Capabilities: {capabilities}
Reputation: {reputationScore}
```

---

## API Architecture

### Layer Structure

```
Routes (Fastify handlers)
  → Services (business logic)
    → Repositories (data access)
    → External clients (viem, Pinata, Lit)
```

### Service Registry (app.ts)

All services are instantiated in `buildApp()` and registered as Fastify decorators:

| Decorator | Service | Dependencies |
|-----------|---------|-------------|
| `agentService` | AgentService | AgentRepository, CacheRepository, FingerprintService, IpfsService, GraphService, PublicClient, WalletClient |
| `siwaService` | SIWAService | NonceRepository, chainId |
| `reputationService` | ReputationService | Supabase, CacheRepository |
| `graphService` | GraphService | Supabase, CacheRepository |
| `mpcService` | MpcService | LIT_NETWORK config |
| `kycService` | KycService | Supabase, CacheRepository |
| `sessionRepo` | SessionRepository | Redis |
| `nonceRepo` | NonceRepository | Redis |

### Complete API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/health` | Public | Health check |
| GET | `/docs` | Public | Swagger UI |
| POST | `/v1/agents` | API key | Create agent |
| GET | `/v1/agents/:fingerprint` | Public | Get agent details |
| GET | `/v1/agents/:fingerprint/reputation` | Public | Get reputation score |
| GET | `/v1/agents/:fingerprint/activity` | API key | Get activity log (paginated) |
| GET | `/v1/agents/:fingerprint/kyc` | Public | Get KYC status |
| POST | `/v1/agents/:fingerprint/kyc` | API key | Submit KYC verification |
| POST | `/v1/agents/:fingerprint/sign` | Session key | Sign message via MPC |
| POST | `/v1/agents/:fingerprint/send-tx` | Session key | Send transaction via MPC |
| POST | `/v1/auth/siwa/challenge` | Public | Generate SIWA challenge |
| POST | `/v1/auth/siwa/verify` | Public | Verify SIWA signature |
| GET | `/v1/graph/:fingerprint/connections` | API key | Get graph connections |
| GET | `/v1/graph/trust-path` | API key | Compute trust path |

### Middleware Stack

1. **Security Headers** — HSTS, X-Content-Type-Options, X-Frame-Options
2. **Request ID** — X-Request-ID header for tracing
3. **CORS** — Configurable via `API_CORS_ORIGIN`
4. **Rate Limiting** — 100 requests/minute per IP (Redis-backed)
5. **Error Handler** — Maps ApiError to structured JSON responses

---

## SDK Architecture

### Layered Design (All 3 SDKs)

```
AIPClient (public API)
  ├── AgentModule        — createAgent, getAgent, getAgentsByOwner
  ├── AuthModule         — authenticate, getChallenge, verify
  ├── ReputationModule   — getReputation
  ├── GraphModule        — getConnections
  ├── LifecycleModule    — getState
  └── SigningModule      — signMessage, sendTransaction
        │
        ├── HttpTransport — REST API calls with API key auth
        ├── ChainTransport — Direct on-chain reads via viem (TS only)
        └── LocalCache — In-memory TTL cache
```

### Cache TTLs

| Data | TTL |
|------|-----|
| Agent details | 60 seconds |
| Reputation score | 30 seconds |
| Graph connections | 120 seconds |
| Lifecycle state | 10 seconds |

### SDK Comparison

| Feature | TypeScript | Python | Dart/Flutter |
|---------|-----------|--------|-------------|
| HTTP Client | fetch | httpx (async) | http |
| Hashing | viem/keccak256 | eth_hash | pointycastle |
| Types | @aip/shared | pydantic v2 | fromJson/toJson |
| Build | tsup (ESM+CJS) | hatchling | dart pub |
| Tests | vitest | pytest | dart test |

---

## Database Schema

### Entity-Relationship Overview

```
agents ──────────┬──► interactions
                 ├──► agent_reputation
                 ├──► agent_kyc
                 └──► graph_edges (from/to)

api_keys ──► owner_did reference
```

### Tables

| Table | Purpose | Key Indexes |
|-------|---------|-------------|
| `agents` | Core agent registry | fingerprint (unique), owner_did, state |
| `api_keys` | API authentication | key_hash (unique), owner_did |
| `interactions` | Activity log | from_fingerprint, to_fingerprint, created_at |
| `graph_edges` | Trust graph | from_node, to_node, edge_type, weight |
| `agent_reputation` | 6 reputation metrics | fingerprint (unique), composite_score |
| `agent_kyc` | KYC verification | fingerprint (unique), status, expires_at |

All tables have:
- Row Level Security (RLS) enabled
- `updated_at` triggers (auto-set on UPDATE)
- Proper foreign key relationships

---

## Frontend Architecture (Explorer)

### Technology Stack

| Library | Version | Purpose |
|---------|---------|---------|
| Next.js | 14.2.35 | App Router, SSR/SSG |
| React | 18 | UI framework |
| Tailwind CSS | 3.4 | Utility-first styling |
| Zustand | 5.0 | Global state management |
| TanStack Query | 5.96 | Server state, caching |
| react-force-graph-2d | 1.29 | Graph visualization |
| lucide-react | 1.7 | Icons |

### Page Structure

```
/                           — Explorer home (search + feature cards)
/agents/[fingerprint]       — Agent profile (identity, reputation, graph, activity)
/graph                      — Graph explorer + trust path computation
/dashboard                  — Owner dashboard (agent lookup)
/create                     — Create agent wizard (3-step form)
```

### Component Hierarchy

```
RootLayout
├── Providers (QueryClientProvider)
├── Navbar
└── Page Content
    ├── UI Components (Card, Badge, Button, Input, Spinner)
    ├── Agent Components (AgentCard, ReputationGauge, ReputationBreakdown, ActivityTable)
    └── Graph Components (GraphView — dynamic import, canvas rendering)
```

---

## Smart Contract Architecture

### Inheritance Hierarchy

```
OpenZeppelin ERC721Enumerable
  └── SoulboundERC721 (transfer restriction via _update override)
        └── AgentRegistry (createAgent, getAgent, ERC-721 facade)

OpenZeppelin AccessControl
  ├── AgentIdentity (fingerprint storage, DID resolution)
  ├── AgentLifecycle (state machine, disputes)
  ├── AgentReputation (oracle-fed metrics, decay)
  └── AgentActivity (interaction logging)

OpenZeppelin Pausable
  ├── AgentRegistry
  └── AgentLifecycle
```

### Access Control Roles

| Role | Constant | Who Gets It |
|------|----------|-------------|
| `DEFAULT_ADMIN_ROLE` | `0x00` | Deployer → Timelock (mainnet) |
| `REGISTRY_ROLE` | `keccak256("REGISTRY_ROLE")` | AgentRegistry, AgentLifecycle |
| `KEEPER_ROLE` | `keccak256("KEEPER_ROLE")` | Automated keeper (inactivity) |
| `ORACLE_ROLE` | `keccak256("ORACLE_ROLE")` | Reputation oracle |
| `GUARDIAN_ROLE` | `keccak256("GUARDIAN_ROLE")` | Dispute resolution |
| `GOVERNANCE_ROLE` | `keccak256("GOVERNANCE_ROLE")` | Soulbound transfer override |

### Deployment (Mainnet)

The `DeployMainnet.s.sol` script:
1. Deploys a `TimelockController` with 48-hour delay
2. Deploys all 5 contracts
3. Grants inter-contract roles (REGISTRY_ROLE, KEEPER_ROLE, ORACLE_ROLE)
4. Transfers `DEFAULT_ADMIN_ROLE` from deployer to Timelock
5. Deployer renounces admin — only Timelock can modify roles

### Live Deployment: Base Sepolia (Chain 84532)

| Contract | Address |
|----------|---------|
| AgentRegistry | `0x1fa22f9F6EFaF2F845B30F05a79b8f6Dd3d85F4A` |
| AgentIdentity | `0xA4183A2501df697D7D8E0c36BaCdfD4EE9fc0C58` |
| AgentLifecycle | `0x478398A5897e5b7C08B1f0514C65dfc48F161908` |
| AgentReputation | `0xb5dEE24bcb0A1012d64EEb744d0CCd4CbF59AEf6` |
| AgentActivity | `0x000775f8dc336F2A3931254BD428C35c3B5bA5BC` |

---

## Subgraph (The Graph)

### Indexed Entities

| Entity | Source Contract | Events |
|--------|----------------|--------|
| Agent | AgentRegistry | AgentCreated, AgentMetadataUpdated |
| Interaction | AgentActivity | AgentInteraction |
| Authentication | AgentActivity | AgentAuthentication |
| StateTransition | AgentLifecycle | StateChanged |
| ScoreUpdate | AgentReputation | ScoreUpdated |
| Dispute | AgentLifecycle | DisputeFiled, DisputeResolved |

---

## Agent Skills Architecture

AIP ships as a native agent skill across three major AI platforms, enabling any AI agent to register identity, authenticate, build reputation, and traverse trust graphs without leaving its native environment.

### Design Principle: Shared Core

All three platform adapters wrap a single shared foundation — `@aip/agent-core` — ensuring identical behavior across Claude, OpenClaw, and OpenAI Codex.

```
┌─────────────────────────────────────────────────────────┐
│                   Platform Adapters                      │
│                                                          │
│  ┌─────────────┐  ┌───────────────┐  ┌───────────────┐  │
│  │ Claude MCP   │  │ OpenClaw      │  │ OpenAI Codex  │  │
│  │ Server       │  │ Plugin        │  │ Adapter       │  │
│  │              │  │               │  │               │  │
│  │ 10 Tools     │  │ 10 Tools      │  │ 10 Functions  │  │
│  │ 3 Resources  │  │ Auto-Verify   │  │ Executor      │  │
│  │ 3 Prompts    │  │ Rep Monitor   │  │ Assistant     │  │
│  │ stdio/SSE    │  │ Memory        │  │ OpenAPI Spec  │  │
│  │              │  │ CLI           │  │ Plugin JSON   │  │
│  └──────┬───────┘  └───────┬───────┘  └───────┬───────┘  │
│         │                  │                   │          │
│  ┌──────▼──────────────────▼───────────────────▼───────┐  │
│  │               @aip/agent-core                        │  │
│  │   10 handlers · Zod validation · Output formatters   │  │
│  └──────────────────────┬──────────────────────────────┘  │
│                         │                                 │
│  ┌──────────────────────▼──────────────────────────────┐  │
│  │               @aip/sdk (TypeScript SDK)              │  │
│  └─────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
```

### Tools (Common Across All Platforms)

All 10 tools share identical semantics:

| Tool | SDK Method | Description |
|------|-----------|-------------|
| `aip_register` | `createAgent()` | Mint soulbound NFT + fingerprint + TBA wallet |
| `aip_identity` | `getAgent()` | Look up agent by fingerprint (DID, state, wallet, metadata) |
| `aip_reputation` | `getReputation()` | KYA score (0-1000) with 6-metric breakdown and tier |
| `aip_authenticate` | `getChallenge()` | Issue SIWA challenge for the agent to sign |
| `aip_trust_path` | `getGraph()` + BFS | Compute trust path (0.8 decay/hop, max 5 hops) |
| `aip_graph` | `getGraph()` | Get trust graph connections at depth 1-3 |
| `aip_sign` | `signMessage()` | MPC-sign a message via Lit Protocol PKP |
| `aip_send_tx` | `sendTransaction()` | MPC-sign and broadcast a transaction |
| `aip_lifecycle` | `getState()` | Get lifecycle state (Active/Inactive/Suspended/Dead) |
| `aip_interact` | `getAgent()` (verify) | Log agent-to-agent interaction to build trust graph |

### @aip/agent-core

Platform-agnostic shared foundation. Every handler follows the same contract:

```typescript
type ToolHandler<TInput, TOutput> = (
  input: TInput,
  ctx: ToolContext,
) => Promise<ToolResult<TOutput>>;

interface ToolContext {
  client: AIPClient;
  config: {
    selfFingerprint?: string;
    autoVerify?: boolean;
    lowTrustThreshold?: number;
  };
}

interface ToolResult<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
  metadata?: { cached: boolean; latencyMs: number };
}
```

Key modules:
- **`handlers/`** — 10 handler functions with Zod input validation
- **`schemas/`** — Zod schemas for all tool inputs (fingerprint, DID, address patterns)
- **`formatters/`** — Reputation tier labels, state labels, metric formatting
- **`validation/`** — Fingerprint (`0x[a-fA-F0-9]{64}`) and DID (`did:ethr:*`/`did:key:*`) validators

### @aip/mcp-server (Claude)

MCP (Model Context Protocol) server exposing AIP as tools, resources, and prompts for Claude.

**Transport:** `stdio` for Claude Code CLI, compatible with Claude Desktop.

**Installation:**
```json
{
  "mcpServers": {
    "aip": {
      "command": "npx",
      "args": ["-y", "@aip/mcp-server"],
      "env": {
        "AIP_API_URL": "https://api.aip.protocol",
        "AIP_API_KEY": "sk-..."
      }
    }
  }
}
```

**Resources** (browsable data):

| URI Template | Description |
|-------------|-------------|
| `aip://agents/{fingerprint}` | Agent identity as structured JSON |
| `aip://reputation/{fingerprint}` | Reputation score breakdown |
| `aip://graph/{fingerprint}` | Trust graph connections |

**Prompts** (pre-built workflows):

| Prompt | Parameters | Workflow |
|--------|-----------|----------|
| `verify-agent` | fingerprint | Call identity → reputation → lifecycle, summarize trust |
| `assess-trust` | from, to | Compute trust path, compare reputation scores |
| `register-self` | ownerDID, name | Guided agent registration wizard |

Tool outputs are formatted as readable markdown (tables, lists) rather than raw JSON.

### @aip/openclaw-plugin (OpenClaw)

Full OpenClaw Plugin SDK integration with typed tools, lifecycle hooks, background services, memory supplements, and CLI commands.

**Installation (`~/.openclaw/openclaw.json`):**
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
          "autoVerify": true,
          "lowTrustThreshold": 200
        }
      }
    }
  }
}
```

**Unique capabilities beyond tools:**

| Feature | Description |
|---------|-------------|
| **Auto-Verify Hook** | `before_tool_call` hook automatically checks agent identity and reputation before any cross-agent tool call. Blocks Suspended/Dead agents. Warns on low reputation. Fails open on network errors. |
| **Reputation Monitor** | Background service (30-min interval) that watches the agent's own reputation score for decay or decreases |
| **Identity Context** | Memory prompt supplement that injects the agent's fingerprint, DID, state, and reputation into every conversation turn |
| **CLI Commands** | `aip status` (health check), `aip whoami` (own identity), `aip lookup <fp>` (any agent) |

**Auto-Verify Decision Matrix:**

| Condition | Action |
|-----------|--------|
| No fingerprint in args | Pass (no decision) |
| Fingerprint is self | Pass |
| Tool starts with `aip_` | Pass (AIP tools handle own validation) |
| Agent not found on-chain | **Block** — "no AIP identity" |
| Agent is Suspended/Dead | **Block** — "interaction blocked for safety" |
| Reputation < threshold | **Warn** (log) but pass |
| AIP API unreachable | Pass (fail open) |

### @aip/codex-adapter (OpenAI Codex)

OpenAI Assistants API / function calling adapter with pre-built function definitions, an executor, and an assistant factory.

**Usage with Assistants API:**
```typescript
import { allFunctions, AIPFunctionExecutor } from '@aip/codex-adapter';

const executor = new AIPFunctionExecutor({
  apiKey: process.env.AIP_API_KEY,
  apiUrl: process.env.AIP_API_URL,
});

// In the run loop, handle function calls:
const output = await executor.execute(
  toolCall.function.name,     // e.g. "aip_reputation"
  toolCall.function.arguments // JSON string
);
```

**Components:**

| Export | Description |
|--------|-------------|
| `allFunctions` | Array of 10 `ChatCompletionTool` definitions with JSON Schema parameters |
| `AIPFunctionExecutor` | Routes function calls to agent-core handlers, returns JSON results |
| `createAIPAssistant()` | Creates an OpenAI Assistant pre-loaded with all AIP tools and identity-aware instructions |
| `generateOpenAPISpec()` | Generates OpenAPI 3.1 spec from function definitions |
| `ai-plugin.json` | ChatGPT plugin manifest for plugin store submission |

### OpenClaw Skill (Shell-Based)

A lightweight, shell-script-based skill for OpenClaw agents. No SDK installation required — just SKILL.md and bash scripts.

```
openclaw-skill/skill/
├── SKILL.md                  — Skill definition (YAML frontmatter + markdown instructions)
├── references/
│   └── api-reference.md      — API endpoint documentation
└── scripts/
    ├── register.sh           — Interactive agent registration with device identity auto-detection
    ├── check_identity.sh     — On-chain identity verification + hierarchy + reputation
    ├── setup_credentials.sh  — API key storage
    └── api.sh                — Universal CLI (11 commands)
```

**`register.sh` flow:**
1. Auto-detects OpenClaw device identity from `~/.openclaw/identity/device.json`
2. Auto-extracts `ownerAddress` from `did:ethr` DIDs
3. Prompts for agent name, model config, capabilities
4. Optionally links to a parent agent via `parentFingerprint`
5. Calls `POST /v1/agents` with `deviceId`, `ownerAddress`, `parentFingerprint`
6. Saves credentials to `~/.config/aip/credentials.json`

**`check_identity.sh` displays:**
- Identity verification (fingerprint, DID, state, TBA wallet)
- Hierarchy section (parent agent, children, OWNED_BY target)
- Local device identity detection
- Reputation score with 6-metric breakdown

---

## CI/CD Pipeline

### Jobs

| Job | Trigger | What It Does |
|-----|---------|-------------|
| `lint-and-typecheck` | Push/PR to main/develop | `pnpm turbo lint typecheck` |
| `build-explorer` | Push/PR to main/develop | Build shared + explorer |
| `build-agent-skills` | Push/PR to main/develop | Build shared → sdk → agent-core → mcp-server, openclaw-plugin, codex-adapter |
| `test-contracts` | Push/PR to main/develop | `forge build`, `forge test -vvv`, `forge snapshot --check` |
| `test-packages` | Push/PR to main/develop | Build + test all packages (with Postgres/Redis services) |

---

## Security Model

### API Security

- **Security Headers**: HSTS (1 year), X-Frame-Options: DENY, X-Content-Type-Options: nosniff
- **Rate Limiting**: 100 req/min per IP via @fastify/rate-limit (Redis-backed)
- **API Key Auth**: SHA-256 hashed keys validated against `api_keys` table
- **SIWA Sessions**: 1-hour TTL, Redis-backed, session key required for signing operations
- **Nonce Protection**: 5-minute TTL, single-use, atomic consume to prevent replay attacks
- **Request ID**: UUID per request for distributed tracing

### Smart Contract Security

- **Soulbound**: Transfer restriction prevents identity theft
- **Role-Based Access**: Granular roles (KEEPER, ORACLE, GUARDIAN, GOVERNANCE, REGISTRY)
- **Timelock**: 48-hour delay on admin operations in production
- **Pausable**: AgentRegistry and AgentLifecycle can be paused in emergencies
- **Custom Errors**: Gas-efficient error handling (no string messages on-chain)

### Database Security

- **Row Level Security**: All tables have RLS enabled
- **Service Role**: API uses Supabase service key (bypasses RLS for server-side operations)
- **No Direct DB Access**: All client access goes through the API layer
