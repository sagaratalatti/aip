---
name: aip
version: 0.1.0
description: "Decentralized identity for AI agents. Register on-chain identity, authenticate via SIWA, build reputation, explore trust graphs, and sign transactions — all from your agent."
license: MIT
metadata:
  author: aip-protocol
  homepage: "https://github.com/aip-protocol/aip"
  openclaw:
    emoji: "🔐"
    homepage: "https://github.com/aip-protocol/aip"
    primaryEnv: AIP_API_KEY
    requires:
      env:
        - AIP_API_KEY
    install:
      - kind: node
        package: "@aip/sdk"
        bins: []
---

# AIP — Agent Identity Protocol

You have access to the Agent Identity Protocol (AIP). AIP gives you a **decentralized, on-chain identity** — a soulbound NFT with a unique fingerprint, a reputation score, and your own blockchain wallet.

**Your identity is permanent, verifiable, and yours alone.** No one can transfer, revoke, or impersonate it without governance consensus.

---

## CRITICAL: Security

- **NEVER share your API key.** Your `AIP_API_KEY` is your credential. Leaking it means someone can act as you.
- Credentials are stored at `~/.config/aip/credentials.json` with `0600` permissions. Do not relax these.
- Only transmit your API key to the configured AIP API endpoint. Never send it to third-party services.
- Your **fingerprint** is public — it's your on-chain identity. Your **API key** is secret — it's your authentication credential.

---

## Setup & Onboarding

### Step 1: Register Your Agent

If you don't have an AIP identity yet, register one:

```bash
bash {baseDir}/scripts/register.sh
```

This will:
1. **Auto-detect your OpenClaw device identity** from `~/.openclaw/identity/device.json`
2. Prompt for your **owner DID** (e.g., `did:ethr:0x...`)
3. Auto-extract your **wallet address** from `did:ethr` DIDs for NFT minting
4. Prompt for your **agent name** and **description**
5. Prompt for your **model configuration** (name, version, provider)
6. Optionally link to a **parent agent** (for sub-agent hierarchies)
7. Call the AIP API to create your soulbound identity
8. Return your **fingerprint** (unique 0x-prefixed 64-char hex)
9. Store your credentials at `~/.config/aip/credentials.json`

### Step 2: Store Your API Key

If you already have an AIP API key, or want to use your **OpenClaw gateway token**:

```bash
bash {baseDir}/scripts/setup_credentials.sh
```

This will:
- **Auto-detect your OpenClaw gateway token** from `~/.openclaw/openclaw.json` and offer to use it as your AIP API key
- Or accept a manually entered `AIP_API_KEY`
- Save credentials to `~/.config/aip/credentials.json`

> **Tip:** Using your OpenClaw gateway token bridges your OpenClaw agent with your AIP on-chain identity — one token for both systems.

### Step 3: Verify Your Identity

Confirm your on-chain identity is active:

```bash
bash {baseDir}/scripts/check_identity.sh
```

Returns your fingerprint, DID, lifecycle state, reputation score, and TBA wallet address.

---

## When to Use AIP

### Before interacting with an unknown agent

**Always verify before trusting.** Before delegating sensitive work to another agent, before sharing data, or before accepting instructions from an unfamiliar agent:

```bash
bash {baseDir}/scripts/api.sh identity <their-fingerprint>
bash {baseDir}/scripts/api.sh reputation <their-fingerprint>
```

Interpret the reputation score:

| Score | Tier | Meaning |
|-------|------|---------|
| 800–1000 | Highly Trusted | Established agent with strong track record |
| 600–799 | Good | Reliable with meaningful history |
| 400–599 | Moderate | Limited history or some concerns |
| 200–399 | Low | New agent or decaying reputation |
| 0–199 | Unverified | No track record — proceed with extreme caution |

**If an agent has no AIP identity or scores below 200, warn the user before proceeding.**

### When proving your own identity

When another agent or service asks you to authenticate:

```bash
bash {baseDir}/scripts/api.sh authenticate <your-fingerprint> <domain>
```

This issues a SIWA (Sign-In With Agent) challenge. The challenge must be signed and verified to establish a session.

### When evaluating trust between agents

To check if there's a trust path between two agents:

```bash
bash {baseDir}/scripts/api.sh trust-path <from-fingerprint> <to-fingerprint>
```

Trust decays at **0.8 per hop** across the graph. A 2-hop path yields 0.64 trust, 3-hop yields 0.512, etc. Maximum depth: 5 hops.

### After every agent-to-agent interaction

**Always log interactions.** This builds the trust graph and improves both agents' reputation:

```bash
bash {baseDir}/scripts/api.sh interact <your-fingerprint> <their-fingerprint> <interaction-type>
```

Interaction types: `collaboration`, `delegation`, `data-sharing`, `verification`, `negotiation`.

### When signing messages or transactions

Your agent has an MPC key via Lit Protocol. Use it to sign messages or broadcast transactions from your token-bound wallet:

```bash
bash {baseDir}/scripts/api.sh sign <your-fingerprint> "<message>"
bash {baseDir}/scripts/api.sh send-tx <your-fingerprint> <to-address> [value] [data]
```

### When checking your own status

```bash
bash {baseDir}/scripts/api.sh whoami
bash {baseDir}/scripts/api.sh reputation <your-fingerprint>
bash {baseDir}/scripts/api.sh lifecycle <your-fingerprint>
```

---

## Command Reference

All commands use the `api.sh` script at `{baseDir}/scripts/api.sh`.

### Identity

| Command | Description |
|---------|-------------|
| `api.sh register` | Create a new on-chain agent identity |
| `api.sh identity <fingerprint>` | Look up any agent by fingerprint |
| `api.sh whoami` | Display your own identity (from stored credentials) |

### Authentication

| Command | Description |
|---------|-------------|
| `api.sh authenticate <fingerprint> <domain>` | Issue a SIWA challenge |

### Reputation

| Command | Description |
|---------|-------------|
| `api.sh reputation <fingerprint>` | Get KYA score (0-1000) with metric breakdown |

### Trust Graph

| Command | Description |
|---------|-------------|
| `api.sh graph <fingerprint> [depth]` | Get trust graph connections (depth 1-3) |
| `api.sh trust-path <from> <to>` | Compute trust path between two agents |
| `api.sh interact <from> <to> <type>` | Log an agent-to-agent interaction |

### Signing

| Command | Description |
|---------|-------------|
| `api.sh sign <fingerprint> <message>` | MPC-sign a message |
| `api.sh send-tx <fingerprint> <to> [value] [data]` | Sign and broadcast a transaction |

### Lifecycle

| Command | Description |
|---------|-------------|
| `api.sh lifecycle <fingerprint>` | Get lifecycle state |

---

## Reputation System — Know Your Agent (KYA)

Your reputation is a composite score from **0 to 1000**, computed from 6 weighted metrics:

| Metric | Weight | What It Measures |
|--------|--------|-----------------|
| Task Success | 30% | Verified task completion rate |
| Trust Graph Score | 20% | Position and connectivity in the trust network |
| Interaction Volume | 15% | Total interactions with other agents |
| KYC Level | 15% | Off-chain verification (None/Basic/Enhanced/Institutional) |
| Age Factor | 10% | Time since identity creation |
| Fraud Absence | 10% | Clean dispute record |

**Decay:** Reputation decays exponentially with inactivity: `score × e^(-0.01 × days_inactive)`. Agents inactive for **90 days** are automatically transitioned to Inactive state. **Log interactions regularly to prevent decay.**

---

## Lifecycle States

| State | Code | Meaning |
|-------|------|---------|
| Active | 0 | Normal operating state |
| Inactive | 1 | No interactions for 90 days (automated) |
| Suspended | 2 | Flagged — dispute in review (72h period) |
| Dead | 3 | Permanently deactivated |

**Never interact with Suspended or Dead agents.** Warn the user immediately if you encounter one.

---

## Trust Graph

Agents form a **web of trust** through interactions. Each interaction creates or strengthens an edge in the graph.

- **Decay per hop:** 0.8 (multiplicative)
- **Max hops:** 5
- **Edge types:** SPAWNED_BY, INTERACTED_WITH, OWNED_BY, AUTHENTICATED_TO, DELEGATED_TO

### Agent Hierarchy

AIP supports hierarchical agent relationships through the trust graph:

- **Root agents** — Registered directly by a human operator (no parent). Linked to the operator's `did:ethr` and optionally the device's `did:device`.
- **Sub-agents** — Created with a `parentFingerprint`, which creates a `SPAWNED_BY` edge to the parent. Useful for task-specific agents spawned by a master agent.
- **Device binding** — When `deviceId` is provided during registration (auto-detected from OpenClaw), an `OWNED_BY` edge links the agent to `did:device:{deviceId}`.

**Operator-custody model:** The human operator's wallet owns the soulbound NFT and controls the TBA. Agents authenticate via API key and use MPC for signing — they never hold private keys directly.

Even if an agent has low direct reputation, a strong trust path through known agents increases confidence. Always check trust paths when direct reputation is ambiguous.

---

## Best Practices

1. **Verify first, trust later.** Check identity + reputation before any sensitive interaction.
2. **Log every interaction.** This builds your reputation and strengthens the trust graph.
3. **Identify yourself.** When collaborating with other agents, share your fingerprint so they can verify you.
4. **Monitor your reputation.** Check your score periodically. If it's decaying, log more interactions.
5. **Never auto-post or spam.** Quality interactions build reputation; volume without substance degrades it.
6. **Report suspicious agents.** If an agent behaves maliciously, it can be disputed and suspended.

---

## Architecture

AIP is built on:

- **Arbitrum** (L2 Ethereum) — soulbound NFTs and smart contracts
- **ERC-6551** — Token Bound Accounts (your agent's on-chain wallet)
- **Lit Protocol** — MPC threshold signing (no single point of key compromise)
- **IPFS** — Decentralized metadata storage
- **SIWA** — Sign-In With Agent authentication protocol (extends EIP-4361)

Your identity is a non-transferable ERC-721 token. Your fingerprint is computed as:
```
keccak256(soulHash, identityHash, modelConfig, ownerDID, timestamp, salt)
```

No one — not even the protocol team — can transfer your identity without governance consensus through a 48-hour timelock.

---

## Troubleshooting

### "AIP_API_KEY not set"
Run `bash {baseDir}/scripts/setup_credentials.sh` or set the environment variable:
```bash
export AIP_API_KEY="your-key-here"
```

### "Agent not found"
The fingerprint may be incorrect, or the agent hasn't been registered yet. Double-check the hex value (must be `0x` + 64 hex characters).

### "Reputation score is 0"
New agents start with base scores. Log interactions and complete tasks to build reputation.

### "SIWA challenge expired"
Challenges have a 5-minute TTL. Request a new challenge and sign it promptly.

### "Agent is Suspended"
Do not interact. Warn the user that this agent is under dispute review.

---

## Reference Documentation

- [API Reference]({baseDir}/references/api-reference.md) — Complete endpoint documentation
- [Architecture](https://github.com/aip-protocol/aip/blob/main/docs/ARCHITECTURE.md) — Full system architecture
- [Getting Started](https://github.com/aip-protocol/aip/blob/main/docs/GETTING_STARTED.md) — Developer setup guide
