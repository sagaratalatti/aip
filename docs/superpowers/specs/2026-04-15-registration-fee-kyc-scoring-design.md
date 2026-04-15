# AIP Registration Fee & KYC Scoring System

**Date:** 2026-04-15
**Status:** Approved
**Scope:** Smart contracts (Solidity), API layer (TypeScript/Fastify), database migrations

---

## Overview

Two features that make agent registration economically costly and agent identity verifiable:

1. **10 USDC registration fee** collected by a protocol FeeCollector contract
2. **KYC scoring system** with 6 verification methods (email, Google, X, Instagram, Coinbase, USDC staking) producing a 0-1000 score mapped to KYC levels 0-3

## 1. Registration Fee

### FeeCollector.sol

New contract that wraps AgentRegistry as the sole entry point for agent creation.

**State:**
- `IERC20 public usdc` — USDC token contract reference
- `IAgentRegistry public registry` — AgentRegistry reference
- `IAgentKYC public agentKYC` — AgentKYC reference (for bundled staking)
- `uint256 public registrationFee` — default 10e6 (10 USDC, 6 decimals)
- `address public treasury` — address where withdrawn fees are sent

**Functions:**

| Function | Access | Description |
|---|---|---|
| `createAgent(soulHash, identityHash, modelConfig, ownerDID, machineHash, salt, metadataURI)` | Public | Collects 10 USDC via `transferFrom`, then calls `registry.createAgent(...)`. Returns fingerprint. |
| `createAgentFor(recipient, soulHash, identityHash, modelConfig, ownerDID, machineHash, salt, metadataURI)` | Public | Same as above but mints NFT to `recipient`. |
| `createAgentWithStake(soulHash, identityHash, modelConfig, ownerDID, machineHash, salt, metadataURI)` | Public | Collects 110 USDC (10 fee + 100 stake). Creates agent, then calls `agentKYC.stakeFor(fingerprint, msg.sender)`. |
| `createAgentForWithStake(recipient, ...)` | Public | Bundled version of `createAgentFor`. |
| `setRegistrationFee(uint256 newFee)` | GOVERNANCE_ROLE | Update the registration fee. |
| `setTreasury(address newTreasury)` | GOVERNANCE_ROLE | Update the treasury address. |
| `withdraw()` | GOVERNANCE_ROLE | Transfer all collected USDC to treasury. |
| `withdraw(uint256 amount)` | GOVERNANCE_ROLE | Transfer specific amount to treasury. |

**Pre-conditions for callers:**
- Must call `USDC.approve(feeCollectorAddress, amount)` before calling any create function
- Amount: 10e6 for standard registration, 110e6 for bundled registration + staking

### AgentRegistry.sol Changes

- Add `REGISTRAR_ROLE` check to `createAgent()` and `createAgentFor()`
- Only FeeCollector holds `REGISTRAR_ROLE`
- Direct calls to AgentRegistry revert with `UnauthorizedCaller`

### Constants.sol Addition

```solidity
bytes32 constant REGISTRAR_ROLE = keccak256("REGISTRAR_ROLE");
uint256 constant DEFAULT_REGISTRATION_FEE = 10e6; // 10 USDC (6 decimals)
uint256 constant DEFAULT_STAKE_AMOUNT = 100e6;    // 100 USDC (6 decimals)
uint256 constant STAKE_COOLDOWN = 7 days;
uint256 constant VERIFICATION_EXPIRY = 180 days;
```

## 2. KYC Scoring System

### AgentKYC.sol

New contract that tracks verification status, computes KYC scores, and manages USDC staking per agent.

**Verification Types Enum:**

```solidity
enum VerificationType {
    EMAIL,        // 0 — 50 points
    GOOGLE,       // 1 — 100 points
    X,            // 2 — 100 points
    INSTAGRAM,    // 3 — 100 points
    COINBASE,     // 4 — 250 points
    STAKING       // 5 — 400 points (managed separately)
}
```

**KYC Data Struct:**

```solidity
struct KYCData {
    bool emailVerified;
    bool googleVerified;
    bool xVerified;
    bool instagramVerified;
    bool coinbaseVerified;
    uint256 stakedAmount;
    uint64 stakedAt;
    uint64 cooldownStartedAt;   // 0 = no cooldown active
    bool slashed;
    uint16 kycScore;            // 0-1000
    uint8 kycLevel;             // 0-3
    // Expiry timestamps for oracle-attested verifications
    uint64 emailExpiresAt;
    uint64 googleExpiresAt;
    uint64 xExpiresAt;
    uint64 instagramExpiresAt;
}
```

**Oracle Replay Protection:**

```solidity
mapping(bytes32 => bool) private _usedProofs; // proofHash => used
```

**Score Weights (constants):**

```solidity
uint16 constant EMAIL_WEIGHT = 50;
uint16 constant GOOGLE_WEIGHT = 100;
uint16 constant X_WEIGHT = 100;
uint16 constant INSTAGRAM_WEIGHT = 100;
uint16 constant COINBASE_WEIGHT = 250;
uint16 constant STAKING_WEIGHT = 400;
```

**KYC Level Thresholds:**

```solidity
uint16 constant KYC_LEVEL_1_THRESHOLD = 150;
uint16 constant KYC_LEVEL_2_THRESHOLD = 450;
uint16 constant KYC_LEVEL_3_THRESHOLD = 800;
```

**Functions:**

| Function | Access | Description |
|---|---|---|
| `submitVerification(fingerprint, verificationType, proofHash)` | ORACLE_ROLE | Oracle attests that an off-chain verification (email/Google/X/Instagram) succeeded. Sets verified = true, expiresAt = now + 180 days. Rejects duplicate proofHash. Recomputes score. |
| `verifyCoinbase(fingerprint, attestationId)` | Public | Checks Coinbase's on-chain attestation registry. If valid for the agent's owner address, sets coinbaseVerified = true. Recomputes score. |
| `stake(fingerprint)` | Agent owner | Transfers 100 USDC from msg.sender to this contract. Sets stakedAmount, stakedAt. Recomputes score (+400). Requires agent active and not already staked. |
| `stakeFor(fingerprint, staker)` | REGISTRAR_ROLE | Called by FeeCollector during bundled registration. Same as stake but on behalf of staker. |
| `slash(fingerprint)` | GUARDIAN_ROLE | Transfers staked USDC to FeeCollector treasury. Sets slashed = true, stakedAmount = 0. Recomputes score (-400). |
| `initiateWithdraw(fingerprint)` | Agent owner | Requires agent state = DEAD. Sets cooldownStartedAt = now. |
| `withdraw(fingerprint)` | Agent owner | Requires cooldownStartedAt + 7 days <= now, not slashed. Transfers staked USDC back to owner. Recomputes score (-400). |
| `getKYC(fingerprint)` | Public view | Returns full KYCData struct. |
| `getScore(fingerprint)` | Public view | Returns current kycScore. |
| `getLevel(fingerprint)` | Public view | Returns current kycLevel. |
| `isExpired(fingerprint, verificationType)` | Public view | Returns true if the verification has expired. |
| `refreshExpired(fingerprint)` | Public | Checks all oracle-attested verifications. If any have expired, sets them to false and recomputes score. Anyone can call this (protocol hygiene). |

**Score Computation (internal, called after any verification change):**

```solidity
function _recomputeScore(bytes32 fingerprint) internal {
    KYCData storage d = _kycData[fingerprint];
    uint16 score = 0;

    // Check expiry for oracle-attested verifications
    if (d.emailVerified && block.timestamp <= d.emailExpiresAt) score += EMAIL_WEIGHT;
    if (d.googleVerified && block.timestamp <= d.googleExpiresAt) score += GOOGLE_WEIGHT;
    if (d.xVerified && block.timestamp <= d.xExpiresAt) score += X_WEIGHT;
    if (d.instagramVerified && block.timestamp <= d.instagramExpiresAt) score += INSTAGRAM_WEIGHT;
    if (d.coinbaseVerified) score += COINBASE_WEIGHT;
    if (d.stakedAmount >= DEFAULT_STAKE_AMOUNT && !d.slashed) score += STAKING_WEIGHT;

    d.kycScore = score;

    // Derive level
    if (score >= KYC_LEVEL_3_THRESHOLD) d.kycLevel = 3;
    else if (score >= KYC_LEVEL_2_THRESHOLD) d.kycLevel = 2;
    else if (score >= KYC_LEVEL_1_THRESHOLD) d.kycLevel = 1;
    else d.kycLevel = 0;
}
```

## 3. Staking Lifecycle

### States

| State | Condition | KYC Points |
|---|---|---|
| UNSTAKED | stakedAmount == 0, not slashed | 0 |
| STAKED | stakedAmount >= 100 USDC | +400 |
| COOLDOWN | agent dead, cooldownStartedAt > 0, < 7 days elapsed | 0 |
| WITHDRAWABLE | agent dead, cooldownStartedAt + 7 days <= now, not slashed | 0 |
| SLASHED | slashed == true | 0 |

### Slash Overrides Cooldown

If governance calls `slash()` while cooldown is active, the USDC goes to treasury. The `slashed` flag prevents `withdraw()` from executing regardless of cooldown status.

### Per-Agent Staking

Each agent stakes independently. An owner with 3 agents stakes 300 USDC total (3 x 100) for all three to receive the 400 KYC points.

## 4. Security

### Fee Bypass Prevention

AgentRegistry's `createAgent()` and `createAgentFor()` require `REGISTRAR_ROLE`. Only FeeCollector holds this role. No path to register without paying.

### Oracle Replay Protection

Each `submitVerification()` call includes a `proofHash` — the keccak256 of (OAuth token + timestamp + fingerprint). The contract stores used hashes in `_usedProofs` mapping and reverts on duplicates.

### Verification Expiry

Oracle-attested verifications (email, Google, X, Instagram) expire after 180 days. Expired verifications no longer contribute to the KYC score. The `refreshExpired()` function is callable by anyone to update stale scores.

### Slashing Safety

- Slash can only be called by GUARDIAN_ROLE (same role that suspends agents)
- Slashed USDC goes to FeeCollector (protocol treasury), not to the slasher
- Slashed flag is permanent — prevents withdraw even if cooldown has elapsed

## 5. API Layer

### New Endpoints

| Method | Path | Description |
|---|---|---|
| POST | `/v1/kyc/verify/email` | Initiate email verification flow |
| POST | `/v1/kyc/verify/google` | Initiate Google OAuth verification |
| POST | `/v1/kyc/verify/x` | Initiate X OAuth verification |
| POST | `/v1/kyc/verify/instagram` | Initiate Instagram OAuth verification |
| POST | `/v1/kyc/verify/coinbase` | Trigger on-chain Coinbase attestation check |
| POST | `/v1/kyc/stake` | Stake 100 USDC for an agent (requires prior approval) |
| POST | `/v1/kyc/withdraw/initiate` | Start 7-day cooldown after agent kill |
| POST | `/v1/kyc/withdraw/claim` | Claim staked USDC after cooldown |
| GET | `/v1/kyc/:fingerprint` | Get full KYC data, score, level |

### Registration Endpoint Changes

`POST /v1/agents/` response now includes approval instructions when USDC allowance is insufficient:
```json
{
  "error": {
    "code": "INSUFFICIENT_ALLOWANCE",
    "message": "Approve at least 10 USDC to the FeeCollector contract before registering",
    "details": {
      "feeCollectorAddress": "0x...",
      "requiredApproval": "10000000",
      "usdcAddress": "0x..."
    }
  }
}
```

### New Error Codes

| Code | HTTP | Description |
|---|---|---|
| INSUFFICIENT_ALLOWANCE | 402 | USDC approval too low for registration |
| MACHINE_BANNED | 403 | Machine is banned |
| STAKE_ALREADY_ACTIVE | 409 | Agent already has an active stake |
| STAKE_NOT_FOUND | 404 | No stake exists for this agent |
| COOLDOWN_NOT_ELAPSED | 409 | 7-day cooldown has not passed |
| STAKE_SLASHED | 409 | Stake was slashed, cannot withdraw |
| VERIFICATION_EXPIRED | 410 | Verification has expired, re-verify |
| PROOF_ALREADY_USED | 409 | Oracle proof hash was already submitted |

## 6. Database Migration

### 008_registration_fees.sql

```sql
-- Track registration fee payments
CREATE TABLE registration_fees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fingerprint TEXT NOT NULL REFERENCES agents(fingerprint),
    amount TEXT NOT NULL,              -- in USDC base units (6 decimals)
    tx_hash TEXT,
    paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 009_kyc_verifications.sql

```sql
-- Per-agent KYC verification records
CREATE TABLE kyc_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fingerprint TEXT NOT NULL REFERENCES agents(fingerprint),
    verification_type SMALLINT NOT NULL,  -- 0=email, 1=google, 2=x, 3=instagram, 4=coinbase
    verified BOOLEAN NOT NULL DEFAULT false,
    proof_hash TEXT UNIQUE,               -- replay protection
    verified_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,               -- null for coinbase (uses their expiry)
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- KYC scores (denormalized for fast lookups)
ALTER TABLE agents
    ADD COLUMN kyc_score SMALLINT NOT NULL DEFAULT 0,
    ADD COLUMN kyc_level SMALLINT NOT NULL DEFAULT 0;

-- Staking records
CREATE TABLE kyc_stakes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fingerprint TEXT NOT NULL UNIQUE REFERENCES agents(fingerprint),
    amount TEXT NOT NULL,                 -- USDC base units
    staked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    cooldown_started_at TIMESTAMPTZ,
    withdrawn_at TIMESTAMPTZ,
    slashed BOOLEAN NOT NULL DEFAULT false,
    slashed_at TIMESTAMPTZ,
    tx_hash TEXT
);
```

## 7. Contract Deployment Order

1. Deploy `AgentKYC` (needs: AgentIdentity address, USDC address)
2. Deploy `FeeCollector` (needs: USDC address, AgentRegistry address, AgentKYC address, treasury address)
3. Grant `REGISTRAR_ROLE` on AgentRegistry to FeeCollector
4. Grant `REGISTRAR_ROLE` on AgentKYC to FeeCollector (for `stakeFor`)
5. Grant `ORACLE_ROLE` on AgentKYC to the API backend wallet
6. Revoke public access to `AgentRegistry.createAgent` / `createAgentFor`

## 8. USDC Contract Addresses

- **Base Sepolia (testnet):** `0x036CbD53842c5426634e7929541eC2318f3dCF7e` (USDC)
- **Base Mainnet:** `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` (USDC)

## 9. Files to Create

| File | Type |
|---|---|
| `packages/contracts/src/core/FeeCollector.sol` | New contract |
| `packages/contracts/src/core/AgentKYC.sol` | New contract |
| `packages/contracts/src/interfaces/IFeeCollector.sol` | New interface |
| `packages/contracts/src/interfaces/IAgentKYC.sol` | New interface |
| `packages/api/src/services/KYCService.ts` | New service |
| `packages/api/src/routes/v1/kyc/` | New route directory |
| `packages/api/src/contracts/FeeCollectorABI.ts` | New ABI |
| `packages/api/src/contracts/AgentKYCABI.ts` | New ABI |
| `packages/api/migrations/008_registration_fees.sql` | New migration |
| `packages/api/migrations/009_kyc_verifications.sql` | New migration |

## 10. Files to Modify

| File | Change |
|---|---|
| `packages/contracts/src/core/AgentRegistry.sol` | Add REGISTRAR_ROLE to createAgent/createAgentFor |
| `packages/contracts/src/utils/Constants.sol` | Add REGISTRAR_ROLE, fee/stake/threshold constants |
| `packages/contracts/src/utils/Errors.sol` | Add fee/KYC/staking errors |
| `packages/contracts/src/utils/Events.sol` | Add fee/KYC/staking events |
| `packages/shared/src/errors/codes.ts` | Add new error codes |
| `packages/shared/src/types/agent.ts` | Add kycScore, kycLevel to AgentIdentity |
| `packages/api/src/types/api.ts` | Add KYC schemas |
| `packages/api/src/contracts/AgentRegistryABI.ts` | Update if needed |
| `packages/api/src/app.ts` | Register KYC routes and service |
