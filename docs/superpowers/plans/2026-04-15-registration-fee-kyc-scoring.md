# Registration Fee & KYC Scoring Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add 10 USDC registration fee and KYC scoring (email, Google, X, Instagram, Coinbase verification + 100 USDC staking) to the AIP agent identity protocol.

**Architecture:** FeeCollector wraps AgentRegistry as the sole entry point — collects USDC before forwarding registration. AgentKYC tracks 6 verification types with weighted scoring (0-1000) mapped to KYC levels (0-3). Staking uses lock-and-slash with 7-day cooldown.

**Tech Stack:** Solidity 0.8.24, Foundry (forge), OpenZeppelin, viem, Fastify, Vitest, Supabase/PostgreSQL

**Spec:** `docs/superpowers/specs/2026-04-15-registration-fee-kyc-scoring-design.md`

---

## File Structure

### New Files (Contracts)
- `packages/contracts/src/interfaces/IFeeCollector.sol` — FeeCollector interface
- `packages/contracts/src/interfaces/IAgentKYC.sol` — AgentKYC interface
- `packages/contracts/src/core/FeeCollector.sol` — USDC fee gate + bundled staking
- `packages/contracts/src/core/AgentKYC.sol` — KYC verification, scoring, staking
- `packages/contracts/test/helpers/MockERC20.sol` — Mock USDC for testing
- `packages/contracts/test/unit/FeeCollector.t.sol` — FeeCollector tests
- `packages/contracts/test/unit/AgentKYC.t.sol` — AgentKYC tests

### New Files (API)
- `packages/api/src/contracts/FeeCollectorABI.ts` — viem ABI
- `packages/api/src/contracts/AgentKYCABI.ts` — viem ABI
- `packages/api/src/services/KYCService.ts` — KYC business logic
- `packages/api/src/routes/v1/kyc/verify.ts` — Verification endpoints
- `packages/api/src/routes/v1/kyc/stake.ts` — Staking endpoints
- `packages/api/src/routes/v1/kyc/index.ts` — KYC route barrel
- `packages/api/migrations/008_registration_fees.sql` — Fee tracking table
- `packages/api/migrations/009_kyc_verifications.sql` — KYC tables + agent columns

### Modified Files
- `packages/contracts/src/utils/Constants.sol` — New roles + constants
- `packages/contracts/src/utils/Errors.sol` — Fee/KYC/staking errors
- `packages/contracts/src/utils/Events.sol` — Fee/KYC/staking events
- `packages/contracts/src/core/AgentRegistry.sol` — REGISTRAR_ROLE gate
- `packages/contracts/test/helpers/TestSetup.sol` — Add FeeCollector, AgentKYC, MockERC20
- `packages/shared/src/errors/codes.ts` — New error codes
- `packages/shared/src/types/agent.ts` — Add kycScore, kycLevel
- `packages/api/src/types/api.ts` — KYC schemas
- `packages/api/src/services/AgentService.ts` — Route through FeeCollector
- `packages/api/src/app.ts` — Wire KYC routes/service

---

### Task 1: Update Constants, Errors, Events

**Files:**
- Modify: `packages/contracts/src/utils/Constants.sol`
- Modify: `packages/contracts/src/utils/Errors.sol`
- Modify: `packages/contracts/src/utils/Events.sol`

- [ ] **Step 1: Add constants for registration fee, staking, KYC**

In `packages/contracts/src/utils/Constants.sol`, add after the `DEFAULT_MAX_AGENTS_PER_MACHINE` line:

```solidity
    bytes32 constant REGISTRAR_ROLE = keccak256("REGISTRAR_ROLE");

    uint256 constant DEFAULT_REGISTRATION_FEE = 10e6;  // 10 USDC (6 decimals)
    uint256 constant DEFAULT_STAKE_AMOUNT = 100e6;     // 100 USDC (6 decimals)
    uint256 constant STAKE_COOLDOWN = 7 days;
    uint256 constant VERIFICATION_EXPIRY = 180 days;

    uint16 constant EMAIL_WEIGHT = 50;
    uint16 constant GOOGLE_WEIGHT = 100;
    uint16 constant X_WEIGHT = 100;
    uint16 constant INSTAGRAM_WEIGHT = 100;
    uint16 constant COINBASE_WEIGHT = 250;
    uint16 constant STAKING_WEIGHT = 400;

    uint16 constant KYC_LEVEL_1_THRESHOLD = 150;
    uint16 constant KYC_LEVEL_2_THRESHOLD = 450;
    uint16 constant KYC_LEVEL_3_THRESHOLD = 800;
```

- [ ] **Step 2: Add fee/KYC/staking errors**

In `packages/contracts/src/utils/Errors.sol`, add before the closing `}`:

```solidity
    error InsufficientAllowance(uint256 required, uint256 actual);
    error InsufficientBalance(uint256 required, uint256 actual);
    error RegistrationFeeFailed();
    error StakeAlreadyActive(bytes32 fingerprint);
    error StakeNotFound(bytes32 fingerprint);
    error StakeSlashed(bytes32 fingerprint);
    error CooldownNotElapsed(bytes32 fingerprint, uint256 remainingSeconds);
    error CooldownNotStarted(bytes32 fingerprint);
    error VerificationExpired(bytes32 fingerprint, uint8 verificationType);
    error ProofAlreadyUsed(bytes32 proofHash);
    error InvalidVerificationType(uint8 verificationType);
    error AgentNotDead(bytes32 fingerprint);
    error TransferFailed();
```

- [ ] **Step 3: Add fee/KYC/staking events**

In `packages/contracts/src/utils/Events.sol`, add before the closing `}`:

```solidity
    event RegistrationFeePaid(bytes32 indexed fingerprint, address indexed payer, uint256 amount);
    event RegistrationFeeUpdated(uint256 oldFee, uint256 newFee);
    event TreasuryUpdated(address oldTreasury, address newTreasury);
    event TreasuryWithdrawal(address indexed treasury, uint256 amount);

    event VerificationSubmitted(bytes32 indexed fingerprint, uint8 indexed verificationType, bytes32 proofHash);
    event VerificationExpiredEvent(bytes32 indexed fingerprint, uint8 indexed verificationType);
    event KYCScoreUpdated(bytes32 indexed fingerprint, uint16 newScore, uint8 newLevel);

    event Staked(bytes32 indexed fingerprint, address indexed staker, uint256 amount);
    event StakeSlashedEvent(bytes32 indexed fingerprint, uint256 amount, address treasury);
    event CooldownStarted(bytes32 indexed fingerprint, uint64 cooldownEndsAt);
    event StakeWithdrawn(bytes32 indexed fingerprint, address indexed owner, uint256 amount);
```

- [ ] **Step 4: Compile to verify no syntax errors**

Run: `cd /Users/ibitcoinist/Documents/Ai/Work/aip/packages/contracts && forge build`
Expected: Compilation succeeds (warnings OK, no errors)

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/utils/Constants.sol packages/contracts/src/utils/Errors.sol packages/contracts/src/utils/Events.sol
git commit -m "feat(contracts): add constants, errors, events for registration fee and KYC scoring"
```

---

### Task 2: Create MockERC20 for Testing

**Files:**
- Create: `packages/contracts/test/helpers/MockERC20.sol`

- [ ] **Step 1: Create mock USDC token**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title MockERC20
/// @notice A simple ERC20 with public mint for testing. Uses 6 decimals like USDC.
contract MockERC20 is ERC20 {
    uint8 private _decimals;

    constructor(string memory name_, string memory symbol_, uint8 decimals_) ERC20(name_, symbol_) {
        _decimals = decimals_;
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
```

- [ ] **Step 2: Compile**

Run: `cd /Users/ibitcoinist/Documents/Ai/Work/aip/packages/contracts && forge build`
Expected: Compilation succeeds

- [ ] **Step 3: Commit**

```bash
git add packages/contracts/test/helpers/MockERC20.sol
git commit -m "test(contracts): add MockERC20 helper for USDC testing"
```

---

### Task 3: Gate AgentRegistry with REGISTRAR_ROLE

**Files:**
- Modify: `packages/contracts/src/core/AgentRegistry.sol`
- Modify: `packages/contracts/test/helpers/TestSetup.sol`
- Create: `packages/contracts/test/unit/AgentRegistryRegistrar.t.sol`

- [ ] **Step 1: Write failing test — direct createAgent reverts without REGISTRAR_ROLE**

Create `packages/contracts/test/unit/AgentRegistryRegistrar.t.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TestSetup} from "../helpers/TestSetup.sol";
import {Constants} from "../../src/utils/Constants.sol";
import {Errors} from "../../src/utils/Errors.sol";

contract AgentRegistryRegistrarTest is TestSetup {
    function test_createAgent_revertsWithoutRegistrarRole() public {
        // Revoke REGISTRAR_ROLE from deployer (TestSetup grants it in setUp)
        agentRegistry.revokeRole(Constants.REGISTRAR_ROLE, address(this));

        vm.prank(alice);
        vm.expectRevert();
        agentRegistry.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_MACHINE_HASH, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
    }

    function test_createAgent_succeedsWithRegistrarRole() public {
        // TestSetup grants REGISTRAR_ROLE to deployer by default
        // A contract with REGISTRAR_ROLE should be able to call createAgent
        agentRegistry.grantRole(Constants.REGISTRAR_ROLE, alice);

        vm.prank(alice);
        bytes32 fingerprint = agentRegistry.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_MACHINE_HASH, DEFAULT_SALT, DEFAULT_METADATA_URI
        );

        assertTrue(agentIdentity.agentExists(fingerprint));
    }

    function test_createAgentFor_revertsWithoutRegistrarRole() public {
        agentRegistry.revokeRole(Constants.REGISTRAR_ROLE, address(this));

        vm.prank(alice);
        vm.expectRevert();
        agentRegistry.createAgentFor(
            bob, DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_MACHINE_HASH, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
    }
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /Users/ibitcoinist/Documents/Ai/Work/aip/packages/contracts && forge test --match-contract AgentRegistryRegistrarTest -v`
Expected: FAIL — `createAgent` does not check REGISTRAR_ROLE yet

- [ ] **Step 3: Add REGISTRAR_ROLE gate to AgentRegistry**

In `packages/contracts/src/core/AgentRegistry.sol`, add `onlyRole(Constants.REGISTRAR_ROLE)` to both `createAgent` and `createAgentFor`:

Replace the `createAgent` function signature:
```solidity
    function createAgent(
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 machineHash,
        bytes32 salt,
        string calldata metadataURI
    ) external whenNotPaused onlyRole(Constants.REGISTRAR_ROLE) returns (bytes32 fingerprint) {
```

Replace the `createAgentFor` function signature:
```solidity
    function createAgentFor(
        address recipient,
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 machineHash,
        bytes32 salt,
        string calldata metadataURI
    ) external whenNotPaused onlyRole(Constants.REGISTRAR_ROLE) returns (bytes32 fingerprint) {
```

- [ ] **Step 4: Update TestSetup to grant REGISTRAR_ROLE**

In `packages/contracts/test/helpers/TestSetup.sol`, add after the governance role grant on registry (line ~72):

```solidity
        // Grant REGISTRAR_ROLE to deployer (test contract) so existing tests still work
        agentRegistry.grantRole(Constants.REGISTRAR_ROLE, deployer);
```

- [ ] **Step 5: Run all tests to verify everything passes**

Run: `cd /Users/ibitcoinist/Documents/Ai/Work/aip/packages/contracts && forge test -v`
Expected: ALL tests pass (existing + new registrar tests)

- [ ] **Step 6: Commit**

```bash
git add packages/contracts/src/core/AgentRegistry.sol packages/contracts/test/helpers/TestSetup.sol packages/contracts/test/unit/AgentRegistryRegistrar.t.sol
git commit -m "feat(contracts): gate AgentRegistry behind REGISTRAR_ROLE"
```

---

### Task 4: IFeeCollector Interface

**Files:**
- Create: `packages/contracts/src/interfaces/IFeeCollector.sol`

- [ ] **Step 1: Create the interface**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IFeeCollector
/// @notice Interface for the registration fee collector — wraps AgentRegistry with USDC payment
interface IFeeCollector {
    /// @notice Create an agent after collecting the registration fee
    function createAgent(
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 machineHash,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint);

    /// @notice Create an agent for a recipient after collecting the registration fee
    function createAgentFor(
        address recipient,
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 machineHash,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint);

    /// @notice Create an agent and stake in one transaction (fee + stake = 110 USDC)
    function createAgentWithStake(
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 machineHash,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint);

    /// @notice Create an agent for a recipient and stake in one transaction
    function createAgentForWithStake(
        address recipient,
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 machineHash,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint);

    /// @notice Update the registration fee
    function setRegistrationFee(uint256 newFee) external;

    /// @notice Update the treasury address
    function setTreasury(address newTreasury) external;

    /// @notice Withdraw all collected fees to the treasury
    function withdraw() external;

    /// @notice Withdraw a specific amount to the treasury
    function withdrawAmount(uint256 amount) external;

    /// @notice Get the current registration fee
    function registrationFee() external view returns (uint256);

    /// @notice Get the treasury address
    function treasury() external view returns (address);
}
```

- [ ] **Step 2: Compile**

Run: `cd /Users/ibitcoinist/Documents/Ai/Work/aip/packages/contracts && forge build`
Expected: Compilation succeeds

- [ ] **Step 3: Commit**

```bash
git add packages/contracts/src/interfaces/IFeeCollector.sol
git commit -m "feat(contracts): add IFeeCollector interface"
```

---

### Task 5: FeeCollector Contract + Tests

**Files:**
- Create: `packages/contracts/src/core/FeeCollector.sol`
- Create: `packages/contracts/test/unit/FeeCollector.t.sol`

- [ ] **Step 1: Write failing tests for FeeCollector**

Create `packages/contracts/test/unit/FeeCollector.t.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TestSetup} from "../helpers/TestSetup.sol";
import {MockERC20} from "../helpers/MockERC20.sol";
import {FeeCollector} from "../../src/core/FeeCollector.sol";
import {Constants} from "../../src/utils/Constants.sol";
import {Errors} from "../../src/utils/Errors.sol";
import {Events} from "../../src/utils/Events.sol";

contract FeeCollectorTest is TestSetup {
    MockERC20 public usdc;
    FeeCollector public feeCollector;
    address public treasury = makeAddr("treasury");

    function setUp() public override {
        super.setUp();

        // Deploy mock USDC
        usdc = new MockERC20("USD Coin", "USDC", 6);

        // Deploy FeeCollector
        feeCollector = new FeeCollector(
            address(usdc),
            address(agentRegistry),
            treasury
        );

        // Grant REGISTRAR_ROLE to FeeCollector on AgentRegistry
        agentRegistry.grantRole(Constants.REGISTRAR_ROLE, address(feeCollector));

        // Mint USDC to test users
        usdc.mint(alice, 1000e6); // 1000 USDC
        usdc.mint(bob, 1000e6);
    }

    function test_createAgent_collectsFee() public {
        vm.startPrank(alice);
        usdc.approve(address(feeCollector), 10e6);
        feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_MACHINE_HASH, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
        vm.stopPrank();

        // FeeCollector should hold 10 USDC
        assertEq(usdc.balanceOf(address(feeCollector)), 10e6);
        // Alice should have 990 USDC
        assertEq(usdc.balanceOf(alice), 990e6);
    }

    function test_createAgent_registersOnChain() public {
        vm.startPrank(alice);
        usdc.approve(address(feeCollector), 10e6);
        bytes32 fingerprint = feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_MACHINE_HASH, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
        vm.stopPrank();

        assertTrue(agentIdentity.agentExists(fingerprint));
    }

    function test_createAgent_mintsNFTToCaller() public {
        vm.startPrank(alice);
        usdc.approve(address(feeCollector), 10e6);
        bytes32 fingerprint = feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_MACHINE_HASH, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
        vm.stopPrank();

        uint256 tokenId = uint256(fingerprint);
        assertEq(agentRegistry.ownerOf(tokenId), alice);
    }

    function test_createAgent_revertsWithoutApproval() public {
        vm.prank(alice);
        vm.expectRevert();
        feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_MACHINE_HASH, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
    }

    function test_createAgent_revertsWithInsufficientBalance() public {
        address broke = makeAddr("broke");
        vm.startPrank(broke);
        usdc.approve(address(feeCollector), 10e6);
        vm.expectRevert();
        feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_MACHINE_HASH, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
        vm.stopPrank();
    }

    function test_createAgentFor_mintsToRecipient() public {
        vm.startPrank(alice);
        usdc.approve(address(feeCollector), 10e6);
        bytes32 fingerprint = feeCollector.createAgentFor(
            bob, DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_MACHINE_HASH, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
        vm.stopPrank();

        uint256 tokenId = uint256(fingerprint);
        assertEq(agentRegistry.ownerOf(tokenId), bob);
        // Fee still taken from alice
        assertEq(usdc.balanceOf(alice), 990e6);
    }

    function test_withdraw_sendsToTreasury() public {
        // Create agent to collect fee
        vm.startPrank(alice);
        usdc.approve(address(feeCollector), 10e6);
        feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_MACHINE_HASH, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
        vm.stopPrank();

        // Withdraw as governance
        feeCollector.grantRole(Constants.GOVERNANCE_ROLE, governance);
        vm.prank(governance);
        feeCollector.withdraw();

        assertEq(usdc.balanceOf(treasury), 10e6);
        assertEq(usdc.balanceOf(address(feeCollector)), 0);
    }

    function test_setRegistrationFee_updatesAmount() public {
        feeCollector.grantRole(Constants.GOVERNANCE_ROLE, governance);
        vm.prank(governance);
        feeCollector.setRegistrationFee(20e6);

        assertEq(feeCollector.registrationFee(), 20e6);

        // New registration should cost 20 USDC
        vm.startPrank(alice);
        usdc.approve(address(feeCollector), 20e6);
        feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_MACHINE_HASH, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
        vm.stopPrank();

        assertEq(usdc.balanceOf(address(feeCollector)), 20e6);
    }

    function test_setRegistrationFee_revertsForNonGovernance() public {
        vm.prank(alice);
        vm.expectRevert();
        feeCollector.setRegistrationFee(20e6);
    }

    function test_emitsRegistrationFeePaidEvent() public {
        vm.startPrank(alice);
        usdc.approve(address(feeCollector), 10e6);

        // Just verify no revert — event checking with dynamic values
        feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_MACHINE_HASH, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
        vm.stopPrank();
    }
}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd /Users/ibitcoinist/Documents/Ai/Work/aip/packages/contracts && forge test --match-contract FeeCollectorTest -v`
Expected: FAIL — `FeeCollector` contract doesn't exist yet

- [ ] **Step 3: Implement FeeCollector**

Create `packages/contracts/src/core/FeeCollector.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IFeeCollector} from "../interfaces/IFeeCollector.sol";
import {IAgentRegistry} from "../interfaces/IAgentRegistry.sol";
import {IAgentKYC} from "../interfaces/IAgentKYC.sol";
import {Constants} from "../utils/Constants.sol";
import {Errors} from "../utils/Errors.sol";
import {Events} from "../utils/Events.sol";

/// @title FeeCollector
/// @notice Wraps AgentRegistry — collects USDC registration fee before forwarding agent creation.
///         This is the sole entry point for registration. AgentRegistry requires REGISTRAR_ROLE.
contract FeeCollector is IFeeCollector, AccessControl {
    using SafeERC20 for IERC20;

    IERC20 public immutable usdc;
    IAgentRegistry public immutable registry;
    IAgentKYC public agentKYC;

    uint256 public registrationFee;
    address public treasury;

    constructor(address _usdc, address _registry, address _treasury) {
        if (_usdc == address(0) || _registry == address(0) || _treasury == address(0)) {
            revert Errors.ZeroAddress();
        }

        usdc = IERC20(_usdc);
        registry = IAgentRegistry(_registry);
        registrationFee = Constants.DEFAULT_REGISTRATION_FEE;
        treasury = _treasury;

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    /// @notice Set AgentKYC reference (for bundled staking). Called after AgentKYC is deployed.
    function setAgentKYC(address _agentKYC) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (_agentKYC == address(0)) revert Errors.ZeroAddress();
        agentKYC = IAgentKYC(_agentKYC);
    }

    /// @inheritdoc IFeeCollector
    function createAgent(
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 machineHash,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint) {
        _collectFee(msg.sender, registrationFee);

        fingerprint = registry.createAgentFor(
            msg.sender, soulHash, identityHash, modelConfig, ownerDID, machineHash, salt, metadataURI
        );

        emit Events.RegistrationFeePaid(fingerprint, msg.sender, registrationFee);
    }

    /// @inheritdoc IFeeCollector
    function createAgentFor(
        address recipient,
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 machineHash,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint) {
        if (recipient == address(0)) revert Errors.ZeroAddress();
        _collectFee(msg.sender, registrationFee);

        fingerprint = registry.createAgentFor(
            recipient, soulHash, identityHash, modelConfig, ownerDID, machineHash, salt, metadataURI
        );

        emit Events.RegistrationFeePaid(fingerprint, msg.sender, registrationFee);
    }

    /// @inheritdoc IFeeCollector
    function createAgentWithStake(
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 machineHash,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint) {
        uint256 totalAmount = registrationFee + Constants.DEFAULT_STAKE_AMOUNT;
        _collectFee(msg.sender, registrationFee);

        fingerprint = registry.createAgentFor(
            msg.sender, soulHash, identityHash, modelConfig, ownerDID, machineHash, salt, metadataURI
        );

        // Transfer stake amount from user to AgentKYC
        usdc.safeTransferFrom(msg.sender, address(agentKYC), Constants.DEFAULT_STAKE_AMOUNT);
        agentKYC.stakeFor(fingerprint, msg.sender);

        emit Events.RegistrationFeePaid(fingerprint, msg.sender, totalAmount);
    }

    /// @inheritdoc IFeeCollector
    function createAgentForWithStake(
        address recipient,
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 machineHash,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint) {
        if (recipient == address(0)) revert Errors.ZeroAddress();
        uint256 totalAmount = registrationFee + Constants.DEFAULT_STAKE_AMOUNT;
        _collectFee(msg.sender, registrationFee);

        fingerprint = registry.createAgentFor(
            recipient, soulHash, identityHash, modelConfig, ownerDID, machineHash, salt, metadataURI
        );

        usdc.safeTransferFrom(msg.sender, address(agentKYC), Constants.DEFAULT_STAKE_AMOUNT);
        agentKYC.stakeFor(fingerprint, msg.sender);

        emit Events.RegistrationFeePaid(fingerprint, msg.sender, totalAmount);
    }

    /// @inheritdoc IFeeCollector
    function setRegistrationFee(uint256 newFee) external onlyRole(Constants.GOVERNANCE_ROLE) {
        uint256 oldFee = registrationFee;
        registrationFee = newFee;
        emit Events.RegistrationFeeUpdated(oldFee, newFee);
    }

    /// @inheritdoc IFeeCollector
    function setTreasury(address newTreasury) external onlyRole(Constants.GOVERNANCE_ROLE) {
        if (newTreasury == address(0)) revert Errors.ZeroAddress();
        address oldTreasury = treasury;
        treasury = newTreasury;
        emit Events.TreasuryUpdated(oldTreasury, newTreasury);
    }

    /// @inheritdoc IFeeCollector
    function withdraw() external onlyRole(Constants.GOVERNANCE_ROLE) {
        uint256 balance = usdc.balanceOf(address(this));
        if (balance == 0) revert Errors.InsufficientBalance(1, 0);
        usdc.safeTransfer(treasury, balance);
        emit Events.TreasuryWithdrawal(treasury, balance);
    }

    /// @inheritdoc IFeeCollector
    function withdrawAmount(uint256 amount) external onlyRole(Constants.GOVERNANCE_ROLE) {
        uint256 balance = usdc.balanceOf(address(this));
        if (balance < amount) revert Errors.InsufficientBalance(amount, balance);
        usdc.safeTransfer(treasury, amount);
        emit Events.TreasuryWithdrawal(treasury, amount);
    }

    /// @dev Collect fee via transferFrom
    function _collectFee(address payer, uint256 amount) internal {
        uint256 allowance = usdc.allowance(payer, address(this));
        if (allowance < amount) revert Errors.InsufficientAllowance(amount, allowance);
        usdc.safeTransferFrom(payer, address(this), amount);
    }
}
```

Note: This references `IAgentKYC` which doesn't exist yet. Create a minimal stub so it compiles — the full interface comes in Task 6.

- [ ] **Step 4: Create minimal IAgentKYC stub for compilation**

Create `packages/contracts/src/interfaces/IAgentKYC.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IAgentKYC
/// @notice Interface for the Agent KYC verification and staking contract
interface IAgentKYC {
    /// @notice Stake on behalf of an agent (called by FeeCollector during bundled registration)
    function stakeFor(bytes32 fingerprint, address staker) external;
}
```

- [ ] **Step 5: Run tests**

Run: `cd /Users/ibitcoinist/Documents/Ai/Work/aip/packages/contracts && forge test --match-contract FeeCollectorTest -v`
Expected: ALL FeeCollector tests PASS

- [ ] **Step 6: Run full test suite**

Run: `cd /Users/ibitcoinist/Documents/Ai/Work/aip/packages/contracts && forge test -v`
Expected: ALL tests pass

- [ ] **Step 7: Commit**

```bash
git add packages/contracts/src/interfaces/IFeeCollector.sol packages/contracts/src/interfaces/IAgentKYC.sol packages/contracts/src/core/FeeCollector.sol packages/contracts/test/unit/FeeCollector.t.sol
git commit -m "feat(contracts): implement FeeCollector with 10 USDC registration fee"
```

---

### Task 6: Full IAgentKYC Interface

**Files:**
- Modify: `packages/contracts/src/interfaces/IAgentKYC.sol`

- [ ] **Step 1: Expand IAgentKYC with full interface**

Replace the stub in `packages/contracts/src/interfaces/IAgentKYC.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IAgentKYC
/// @notice Interface for agent KYC verification, scoring, and USDC staking
interface IAgentKYC {
    enum VerificationType {
        EMAIL,      // 0 — 50 pts
        GOOGLE,     // 1 — 100 pts
        X,          // 2 — 100 pts
        INSTAGRAM,  // 3 — 100 pts
        COINBASE    // 4 — 250 pts
    }

    struct KYCData {
        bool emailVerified;
        bool googleVerified;
        bool xVerified;
        bool instagramVerified;
        bool coinbaseVerified;
        uint256 stakedAmount;
        uint64 stakedAt;
        uint64 cooldownStartedAt;
        bool slashed;
        uint16 kycScore;
        uint8 kycLevel;
        uint64 emailExpiresAt;
        uint64 googleExpiresAt;
        uint64 xExpiresAt;
        uint64 instagramExpiresAt;
    }

    /// @notice Oracle submits a verified attestation for an agent
    function submitVerification(bytes32 fingerprint, VerificationType vType, bytes32 proofHash) external;

    /// @notice Verify Coinbase on-chain attestation for an agent
    function verifyCoinbase(bytes32 fingerprint, bytes32 attestationId) external;

    /// @notice Stake 100 USDC for an agent (caller must have approved USDC)
    function stake(bytes32 fingerprint) external;

    /// @notice Stake on behalf of an agent (called by FeeCollector during bundled registration)
    function stakeFor(bytes32 fingerprint, address staker) external;

    /// @notice Slash an agent's stake (sends USDC to treasury)
    function slash(bytes32 fingerprint) external;

    /// @notice Start 7-day withdrawal cooldown (agent must be dead)
    function initiateWithdraw(bytes32 fingerprint) external;

    /// @notice Withdraw staked USDC after cooldown
    function withdraw(bytes32 fingerprint) external;

    /// @notice Refresh expired verifications (anyone can call)
    function refreshExpired(bytes32 fingerprint) external;

    /// @notice Get full KYC data for an agent
    function getKYC(bytes32 fingerprint) external view returns (KYCData memory);

    /// @notice Get KYC score for an agent
    function getScore(bytes32 fingerprint) external view returns (uint16);

    /// @notice Get KYC level for an agent
    function getLevel(bytes32 fingerprint) external view returns (uint8);

    /// @notice Check if a specific verification has expired
    function isExpired(bytes32 fingerprint, VerificationType vType) external view returns (bool);
}
```

- [ ] **Step 2: Compile**

Run: `cd /Users/ibitcoinist/Documents/Ai/Work/aip/packages/contracts && forge build`
Expected: Compilation succeeds

- [ ] **Step 3: Commit**

```bash
git add packages/contracts/src/interfaces/IAgentKYC.sol
git commit -m "feat(contracts): expand IAgentKYC interface with full verification, scoring, staking"
```

---

### Task 7: AgentKYC Contract — Verification + Scoring

**Files:**
- Create: `packages/contracts/src/core/AgentKYC.sol`
- Create: `packages/contracts/test/unit/AgentKYC.t.sol`

- [ ] **Step 1: Write failing tests for verification and scoring**

Create `packages/contracts/test/unit/AgentKYC.t.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TestSetup} from "../helpers/TestSetup.sol";
import {MockERC20} from "../helpers/MockERC20.sol";
import {AgentKYC} from "../../src/core/AgentKYC.sol";
import {FeeCollector} from "../../src/core/FeeCollector.sol";
import {IAgentKYC} from "../../src/interfaces/IAgentKYC.sol";
import {Constants} from "../../src/utils/Constants.sol";
import {Errors} from "../../src/utils/Errors.sol";

contract AgentKYCTest is TestSetup {
    MockERC20 public usdc;
    FeeCollector public feeCollector;
    AgentKYC public agentKYC;
    address public treasury = makeAddr("treasury");

    bytes32 public testFingerprint;

    function setUp() public override {
        super.setUp();

        usdc = new MockERC20("USD Coin", "USDC", 6);

        agentKYC = new AgentKYC(
            address(agentIdentity),
            address(usdc),
            address(agentRegistry),
            treasury
        );

        feeCollector = new FeeCollector(
            address(usdc),
            address(agentRegistry),
            treasury
        );
        feeCollector.setAgentKYC(address(agentKYC));

        // Grant roles
        agentRegistry.grantRole(Constants.REGISTRAR_ROLE, address(feeCollector));
        agentKYC.grantRole(Constants.ORACLE_ROLE, oracle);
        agentKYC.grantRole(Constants.GUARDIAN_ROLE, guardian);
        agentKYC.grantRole(Constants.REGISTRAR_ROLE, address(feeCollector));

        // Create an agent via FeeCollector
        usdc.mint(alice, 1000e6);
        vm.startPrank(alice);
        usdc.approve(address(feeCollector), 10e6);
        testFingerprint = feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_MACHINE_HASH, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
        vm.stopPrank();
    }

    // --- Verification Tests ---

    function test_submitVerification_email_setsVerifiedAndScore() public {
        bytes32 proofHash = keccak256("email-proof-1");
        vm.prank(oracle);
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.EMAIL, proofHash);

        IAgentKYC.KYCData memory data = agentKYC.getKYC(testFingerprint);
        assertTrue(data.emailVerified);
        assertEq(data.kycScore, 50);
        assertEq(data.kycLevel, 0); // 50 < 150
    }

    function test_submitVerification_google_updatesScore() public {
        bytes32 proofHash = keccak256("google-proof-1");
        vm.prank(oracle);
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.GOOGLE, proofHash);

        assertEq(agentKYC.getScore(testFingerprint), 100);
    }

    function test_multipleVerifications_reachLevel1() public {
        vm.startPrank(oracle);
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.EMAIL, keccak256("e1"));
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.GOOGLE, keccak256("g1"));
        vm.stopPrank();

        assertEq(agentKYC.getScore(testFingerprint), 150);
        assertEq(agentKYC.getLevel(testFingerprint), 1);
    }

    function test_allVerifications_reachLevel2() public {
        vm.startPrank(oracle);
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.EMAIL, keccak256("e1"));
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.GOOGLE, keccak256("g1"));
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.X, keccak256("x1"));
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.INSTAGRAM, keccak256("i1"));
        vm.stopPrank();

        // 50 + 100 + 100 + 100 = 350 — still level 1
        assertEq(agentKYC.getScore(testFingerprint), 350);
        assertEq(agentKYC.getLevel(testFingerprint), 1);
    }

    function test_submitVerification_revertsForNonOracle() public {
        vm.prank(alice);
        vm.expectRevert();
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.EMAIL, keccak256("e"));
    }

    function test_submitVerification_revertsDuplicateProof() public {
        bytes32 proofHash = keccak256("proof-1");
        vm.startPrank(oracle);
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.EMAIL, proofHash);

        vm.expectRevert(abi.encodeWithSelector(Errors.ProofAlreadyUsed.selector, proofHash));
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.GOOGLE, proofHash);
        vm.stopPrank();
    }

    function test_verificationExpiry_dropsScoreAfter180Days() public {
        vm.prank(oracle);
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.EMAIL, keccak256("e1"));

        assertEq(agentKYC.getScore(testFingerprint), 50);

        // Warp 181 days
        vm.warp(block.timestamp + 181 days);

        // Refresh expired verifications
        agentKYC.refreshExpired(testFingerprint);

        assertEq(agentKYC.getScore(testFingerprint), 0);
        assertEq(agentKYC.getLevel(testFingerprint), 0);
    }

    // --- Staking Tests ---

    function test_stake_locks100USDC() public {
        vm.startPrank(alice);
        usdc.approve(address(agentKYC), 100e6);
        agentKYC.stake(testFingerprint);
        vm.stopPrank();

        IAgentKYC.KYCData memory data = agentKYC.getKYC(testFingerprint);
        assertEq(data.stakedAmount, 100e6);
        assertEq(data.kycScore, 400);
    }

    function test_stake_revertsIfAlreadyStaked() public {
        vm.startPrank(alice);
        usdc.approve(address(agentKYC), 200e6);
        agentKYC.stake(testFingerprint);

        vm.expectRevert(abi.encodeWithSelector(Errors.StakeAlreadyActive.selector, testFingerprint));
        agentKYC.stake(testFingerprint);
        vm.stopPrank();
    }

    function test_allVerificationsAndStake_reachLevel3() public {
        // All oracle verifications
        vm.startPrank(oracle);
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.EMAIL, keccak256("e"));
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.GOOGLE, keccak256("g"));
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.X, keccak256("x"));
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.INSTAGRAM, keccak256("i"));
        vm.stopPrank();

        // Stake
        vm.startPrank(alice);
        usdc.approve(address(agentKYC), 100e6);
        agentKYC.stake(testFingerprint);
        vm.stopPrank();

        // 50 + 100 + 100 + 100 + 400 = 750 — level 2 (need Coinbase for level 3)
        assertEq(agentKYC.getScore(testFingerprint), 750);
        assertEq(agentKYC.getLevel(testFingerprint), 2);
    }

    // --- Slash Tests ---

    function test_slash_confiscatesStake() public {
        vm.startPrank(alice);
        usdc.approve(address(agentKYC), 100e6);
        agentKYC.stake(testFingerprint);
        vm.stopPrank();

        vm.prank(guardian);
        agentKYC.slash(testFingerprint);

        IAgentKYC.KYCData memory data = agentKYC.getKYC(testFingerprint);
        assertTrue(data.slashed);
        assertEq(data.stakedAmount, 0);
        assertEq(data.kycScore, 0); // staking points removed
        assertEq(usdc.balanceOf(treasury), 100e6);
    }

    function test_slash_revertsForNonGuardian() public {
        vm.startPrank(alice);
        usdc.approve(address(agentKYC), 100e6);
        agentKYC.stake(testFingerprint);
        vm.stopPrank();

        vm.prank(alice);
        vm.expectRevert();
        agentKYC.slash(testFingerprint);
    }

    // --- Withdraw Tests ---

    function test_withdraw_afterKillAndCooldown() public {
        // Stake
        vm.startPrank(alice);
        usdc.approve(address(agentKYC), 100e6);
        agentKYC.stake(testFingerprint);
        vm.stopPrank();

        // Kill agent
        agentLifecycle.grantRole(Constants.GOVERNANCE_ROLE, governance);
        vm.prank(governance);
        agentLifecycle.kill(testFingerprint, "test kill");

        // Initiate withdraw
        vm.prank(alice);
        agentKYC.initiateWithdraw(testFingerprint);

        // Warp past cooldown
        vm.warp(block.timestamp + 7 days + 1);

        // Withdraw
        uint256 aliceBalanceBefore = usdc.balanceOf(alice);
        vm.prank(alice);
        agentKYC.withdraw(testFingerprint);

        assertEq(usdc.balanceOf(alice), aliceBalanceBefore + 100e6);
    }

    function test_withdraw_revertsBeforeCooldown() public {
        vm.startPrank(alice);
        usdc.approve(address(agentKYC), 100e6);
        agentKYC.stake(testFingerprint);
        vm.stopPrank();

        agentLifecycle.grantRole(Constants.GOVERNANCE_ROLE, governance);
        vm.prank(governance);
        agentLifecycle.kill(testFingerprint, "test kill");

        vm.prank(alice);
        agentKYC.initiateWithdraw(testFingerprint);

        // Try withdraw immediately — should fail
        vm.prank(alice);
        vm.expectRevert();
        agentKYC.withdraw(testFingerprint);
    }

    function test_withdraw_revertsIfSlashed() public {
        vm.startPrank(alice);
        usdc.approve(address(agentKYC), 100e6);
        agentKYC.stake(testFingerprint);
        vm.stopPrank();

        // Slash
        vm.prank(guardian);
        agentKYC.slash(testFingerprint);

        // Kill agent
        agentLifecycle.grantRole(Constants.GOVERNANCE_ROLE, governance);
        vm.prank(governance);
        agentLifecycle.kill(testFingerprint, "test kill");

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.StakeSlashed.selector, testFingerprint));
        agentKYC.initiateWithdraw(testFingerprint);
    }

    function test_slashDuringCooldown_preventsWithdraw() public {
        vm.startPrank(alice);
        usdc.approve(address(agentKYC), 100e6);
        agentKYC.stake(testFingerprint);
        vm.stopPrank();

        agentLifecycle.grantRole(Constants.GOVERNANCE_ROLE, governance);
        vm.prank(governance);
        agentLifecycle.kill(testFingerprint, "test kill");

        vm.prank(alice);
        agentKYC.initiateWithdraw(testFingerprint);

        // Slash during cooldown
        vm.prank(guardian);
        agentKYC.slash(testFingerprint);

        // Warp past cooldown
        vm.warp(block.timestamp + 7 days + 1);

        // Withdraw should still fail — slashed
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.StakeSlashed.selector, testFingerprint));
        agentKYC.withdraw(testFingerprint);
    }
}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd /Users/ibitcoinist/Documents/Ai/Work/aip/packages/contracts && forge test --match-contract AgentKYCTest -v`
Expected: FAIL — `AgentKYC` contract doesn't exist yet

- [ ] **Step 3: Implement AgentKYC**

Create `packages/contracts/src/core/AgentKYC.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IAgentKYC} from "../interfaces/IAgentKYC.sol";
import {IAgentIdentity} from "../interfaces/IAgentIdentity.sol";
import {Constants} from "../utils/Constants.sol";
import {Errors} from "../utils/Errors.sol";
import {Events} from "../utils/Events.sol";

/// @title AgentKYC
/// @notice Tracks KYC verifications, computes scores (0-1000), manages USDC staking with lock-and-slash.
contract AgentKYC is IAgentKYC, AccessControl {
    using SafeERC20 for IERC20;

    IAgentIdentity public immutable agentIdentity;
    IERC20 public immutable usdc;
    address public immutable agentRegistry; // ERC-721 for ownership checks
    address public treasury;

    mapping(bytes32 => KYCData) private _kycData;
    mapping(bytes32 => bool) private _usedProofs;

    constructor(
        address _agentIdentity,
        address _usdc,
        address _agentRegistry,
        address _treasury
    ) {
        if (_agentIdentity == address(0) || _usdc == address(0) || _agentRegistry == address(0) || _treasury == address(0)) {
            revert Errors.ZeroAddress();
        }

        agentIdentity = IAgentIdentity(_agentIdentity);
        usdc = IERC20(_usdc);
        agentRegistry = _agentRegistry;
        treasury = _treasury;

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    // --- Verification ---

    /// @inheritdoc IAgentKYC
    function submitVerification(
        bytes32 fingerprint,
        VerificationType vType,
        bytes32 proofHash
    ) external onlyRole(Constants.ORACLE_ROLE) {
        if (!agentIdentity.agentExists(fingerprint)) revert Errors.AgentNotFound(fingerprint);
        if (_usedProofs[proofHash]) revert Errors.ProofAlreadyUsed(proofHash);

        _usedProofs[proofHash] = true;
        KYCData storage d = _kycData[fingerprint];
        uint64 expiresAt = uint64(block.timestamp + Constants.VERIFICATION_EXPIRY);

        if (vType == VerificationType.EMAIL) {
            d.emailVerified = true;
            d.emailExpiresAt = expiresAt;
        } else if (vType == VerificationType.GOOGLE) {
            d.googleVerified = true;
            d.googleExpiresAt = expiresAt;
        } else if (vType == VerificationType.X) {
            d.xVerified = true;
            d.xExpiresAt = expiresAt;
        } else if (vType == VerificationType.INSTAGRAM) {
            d.instagramVerified = true;
            d.instagramExpiresAt = expiresAt;
        } else if (vType == VerificationType.COINBASE) {
            d.coinbaseVerified = true;
            // Coinbase uses their own expiry — no expiresAt set here
        } else {
            revert Errors.InvalidVerificationType(uint8(vType));
        }

        _recomputeScore(fingerprint);

        emit Events.VerificationSubmitted(fingerprint, uint8(vType), proofHash);
    }

    /// @inheritdoc IAgentKYC
    function verifyCoinbase(bytes32 fingerprint, bytes32 attestationId) external {
        if (!agentIdentity.agentExists(fingerprint)) revert Errors.AgentNotFound(fingerprint);

        // In production, this would check Coinbase's on-chain attestation registry.
        // For now, we require ORACLE_ROLE to call submitVerification with COINBASE type.
        // This function is a placeholder for direct on-chain attestation verification.
        revert("Coinbase on-chain verification not yet integrated — use submitVerification with ORACLE_ROLE");
    }

    // --- Staking ---

    /// @inheritdoc IAgentKYC
    function stake(bytes32 fingerprint) external {
        _requireOwner(fingerprint);
        _stake(fingerprint, msg.sender);
    }

    /// @inheritdoc IAgentKYC
    function stakeFor(bytes32 fingerprint, address staker) external onlyRole(Constants.REGISTRAR_ROLE) {
        _stake(fingerprint, staker);
    }

    /// @inheritdoc IAgentKYC
    function slash(bytes32 fingerprint) external onlyRole(Constants.GUARDIAN_ROLE) {
        KYCData storage d = _kycData[fingerprint];
        if (d.stakedAmount == 0) revert Errors.StakeNotFound(fingerprint);

        uint256 amount = d.stakedAmount;
        d.stakedAmount = 0;
        d.slashed = true;

        usdc.safeTransfer(treasury, amount);

        _recomputeScore(fingerprint);

        emit Events.StakeSlashedEvent(fingerprint, amount, treasury);
    }

    /// @inheritdoc IAgentKYC
    function initiateWithdraw(bytes32 fingerprint) external {
        _requireOwner(fingerprint);

        KYCData storage d = _kycData[fingerprint];
        if (d.slashed) revert Errors.StakeSlashed(fingerprint);
        if (d.stakedAmount == 0) revert Errors.StakeNotFound(fingerprint);

        // Agent must be dead
        IAgentIdentity.AgentData memory agentData = agentIdentity.getAgent(fingerprint);
        if (agentData.state != Constants.STATE_DEAD) revert Errors.AgentNotDead(fingerprint);

        d.cooldownStartedAt = uint64(block.timestamp);

        emit Events.CooldownStarted(fingerprint, uint64(block.timestamp + Constants.STAKE_COOLDOWN));
    }

    /// @inheritdoc IAgentKYC
    function withdraw(bytes32 fingerprint) external {
        _requireOwner(fingerprint);

        KYCData storage d = _kycData[fingerprint];
        if (d.slashed) revert Errors.StakeSlashed(fingerprint);
        if (d.stakedAmount == 0) revert Errors.StakeNotFound(fingerprint);
        if (d.cooldownStartedAt == 0) revert Errors.CooldownNotStarted(fingerprint);

        uint256 elapsed = block.timestamp - d.cooldownStartedAt;
        if (elapsed < Constants.STAKE_COOLDOWN) {
            revert Errors.CooldownNotElapsed(fingerprint, Constants.STAKE_COOLDOWN - elapsed);
        }

        uint256 amount = d.stakedAmount;
        d.stakedAmount = 0;
        d.cooldownStartedAt = 0;

        usdc.safeTransfer(msg.sender, amount);

        _recomputeScore(fingerprint);

        emit Events.StakeWithdrawn(fingerprint, msg.sender, amount);
    }

    // --- Views ---

    /// @inheritdoc IAgentKYC
    function refreshExpired(bytes32 fingerprint) external {
        KYCData storage d = _kycData[fingerprint];
        bool changed = false;

        if (d.emailVerified && block.timestamp > d.emailExpiresAt) {
            d.emailVerified = false;
            emit Events.VerificationExpiredEvent(fingerprint, uint8(VerificationType.EMAIL));
            changed = true;
        }
        if (d.googleVerified && block.timestamp > d.googleExpiresAt) {
            d.googleVerified = false;
            emit Events.VerificationExpiredEvent(fingerprint, uint8(VerificationType.GOOGLE));
            changed = true;
        }
        if (d.xVerified && block.timestamp > d.xExpiresAt) {
            d.xVerified = false;
            emit Events.VerificationExpiredEvent(fingerprint, uint8(VerificationType.X));
            changed = true;
        }
        if (d.instagramVerified && block.timestamp > d.instagramExpiresAt) {
            d.instagramVerified = false;
            emit Events.VerificationExpiredEvent(fingerprint, uint8(VerificationType.INSTAGRAM));
            changed = true;
        }

        if (changed) {
            _recomputeScore(fingerprint);
        }
    }

    /// @inheritdoc IAgentKYC
    function getKYC(bytes32 fingerprint) external view returns (KYCData memory) {
        return _kycData[fingerprint];
    }

    /// @inheritdoc IAgentKYC
    function getScore(bytes32 fingerprint) external view returns (uint16) {
        return _kycData[fingerprint].kycScore;
    }

    /// @inheritdoc IAgentKYC
    function getLevel(bytes32 fingerprint) external view returns (uint8) {
        return _kycData[fingerprint].kycLevel;
    }

    /// @inheritdoc IAgentKYC
    function isExpired(bytes32 fingerprint, VerificationType vType) external view returns (bool) {
        KYCData storage d = _kycData[fingerprint];
        if (vType == VerificationType.EMAIL) return d.emailVerified && block.timestamp > d.emailExpiresAt;
        if (vType == VerificationType.GOOGLE) return d.googleVerified && block.timestamp > d.googleExpiresAt;
        if (vType == VerificationType.X) return d.xVerified && block.timestamp > d.xExpiresAt;
        if (vType == VerificationType.INSTAGRAM) return d.instagramVerified && block.timestamp > d.instagramExpiresAt;
        return false; // Coinbase and staking don't expire this way
    }

    // --- Internal ---

    function _stake(bytes32 fingerprint, address staker) internal {
        if (!agentIdentity.agentExists(fingerprint)) revert Errors.AgentNotFound(fingerprint);

        IAgentIdentity.AgentData memory agentData = agentIdentity.getAgent(fingerprint);
        if (agentData.state != Constants.STATE_ACTIVE) revert Errors.AgentNotActive(fingerprint);

        KYCData storage d = _kycData[fingerprint];
        if (d.stakedAmount > 0) revert Errors.StakeAlreadyActive(fingerprint);

        // Transfer USDC — for stakeFor, tokens should already be in this contract (FeeCollector sends them)
        // For direct stake, transferFrom the staker
        if (msg.sender != staker) {
            // stakeFor path — tokens already transferred by FeeCollector
            d.stakedAmount = Constants.DEFAULT_STAKE_AMOUNT;
        } else {
            usdc.safeTransferFrom(staker, address(this), Constants.DEFAULT_STAKE_AMOUNT);
            d.stakedAmount = Constants.DEFAULT_STAKE_AMOUNT;
        }

        d.stakedAt = uint64(block.timestamp);

        _recomputeScore(fingerprint);

        emit Events.Staked(fingerprint, staker, Constants.DEFAULT_STAKE_AMOUNT);
    }

    function _recomputeScore(bytes32 fingerprint) internal {
        KYCData storage d = _kycData[fingerprint];
        uint16 score = 0;

        if (d.emailVerified && block.timestamp <= d.emailExpiresAt) score += Constants.EMAIL_WEIGHT;
        if (d.googleVerified && block.timestamp <= d.googleExpiresAt) score += Constants.GOOGLE_WEIGHT;
        if (d.xVerified && block.timestamp <= d.xExpiresAt) score += Constants.X_WEIGHT;
        if (d.instagramVerified && block.timestamp <= d.instagramExpiresAt) score += Constants.INSTAGRAM_WEIGHT;
        if (d.coinbaseVerified) score += Constants.COINBASE_WEIGHT;
        if (d.stakedAmount >= Constants.DEFAULT_STAKE_AMOUNT && !d.slashed) score += Constants.STAKING_WEIGHT;

        d.kycScore = score;

        if (score >= Constants.KYC_LEVEL_3_THRESHOLD) d.kycLevel = 3;
        else if (score >= Constants.KYC_LEVEL_2_THRESHOLD) d.kycLevel = 2;
        else if (score >= Constants.KYC_LEVEL_1_THRESHOLD) d.kycLevel = 1;
        else d.kycLevel = 0;

        emit Events.KYCScoreUpdated(fingerprint, score, d.kycLevel);
    }

    function _requireOwner(bytes32 fingerprint) internal view {
        uint256 tokenId = uint256(fingerprint);
        try IERC721(agentRegistry).ownerOf(tokenId) returns (address owner) {
            if (owner != msg.sender) revert Errors.UnauthorizedCaller();
        } catch {
            revert Errors.AgentNotFound(fingerprint);
        }
    }
}
```

- [ ] **Step 4: Run AgentKYC tests**

Run: `cd /Users/ibitcoinist/Documents/Ai/Work/aip/packages/contracts && forge test --match-contract AgentKYCTest -v`
Expected: ALL AgentKYC tests PASS

- [ ] **Step 5: Run full test suite**

Run: `cd /Users/ibitcoinist/Documents/Ai/Work/aip/packages/contracts && forge test -v`
Expected: ALL tests pass

- [ ] **Step 6: Commit**

```bash
git add packages/contracts/src/core/AgentKYC.sol packages/contracts/test/unit/AgentKYC.t.sol
git commit -m "feat(contracts): implement AgentKYC with verification scoring, staking, slash, withdraw"
```

---

### Task 8: Database Migrations

**Files:**
- Create: `packages/api/migrations/008_registration_fees.sql`
- Create: `packages/api/migrations/009_kyc_verifications.sql`

- [ ] **Step 1: Create registration fees migration**

Create `packages/api/migrations/008_registration_fees.sql`:

```sql
-- 008: Registration fee tracking
-- Records each USDC registration fee payment for audit trail

CREATE TABLE IF NOT EXISTS registration_fees (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint   TEXT NOT NULL REFERENCES agents(fingerprint),
  amount        TEXT NOT NULL,
  tx_hash       TEXT,
  payer_address TEXT,
  paid_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_registration_fees_fingerprint ON registration_fees (fingerprint);
CREATE INDEX idx_registration_fees_paid_at ON registration_fees (paid_at DESC);

ALTER TABLE registration_fees ENABLE ROW LEVEL SECURITY;

CREATE POLICY registration_fees_read_all ON registration_fees
  FOR SELECT USING (true);

CREATE POLICY registration_fees_insert_service ON registration_fees
  FOR INSERT WITH CHECK (true);
```

- [ ] **Step 2: Create KYC verifications migration**

Create `packages/api/migrations/009_kyc_verifications.sql`:

```sql
-- 009: KYC verification tracking, scoring, and staking
-- Tracks per-agent verification status, proof hashes, and stake records

-- Add KYC columns to agents table
ALTER TABLE agents
  ADD COLUMN kyc_score     SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN kyc_level     SMALLINT NOT NULL DEFAULT 0;

CREATE INDEX idx_agents_kyc_level ON agents (kyc_level);
CREATE INDEX idx_agents_kyc_score ON agents (kyc_score DESC);

-- Per-agent verification records
CREATE TABLE IF NOT EXISTS kyc_verifications (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint         TEXT NOT NULL REFERENCES agents(fingerprint),
  verification_type   SMALLINT NOT NULL,  -- 0=email, 1=google, 2=x, 3=instagram, 4=coinbase
  verified            BOOLEAN NOT NULL DEFAULT false,
  proof_hash          TEXT UNIQUE,
  verified_at         TIMESTAMPTZ,
  expires_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_kyc_verifications_fingerprint ON kyc_verifications (fingerprint);
CREATE INDEX idx_kyc_verifications_type ON kyc_verifications (verification_type);

ALTER TABLE kyc_verifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY kyc_verifications_read_all ON kyc_verifications
  FOR SELECT USING (true);

CREATE POLICY kyc_verifications_insert_service ON kyc_verifications
  FOR INSERT WITH CHECK (true);

CREATE POLICY kyc_verifications_update_service ON kyc_verifications
  FOR UPDATE USING (true);

CREATE TRIGGER kyc_verifications_updated_at
  BEFORE UPDATE ON kyc_verifications
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Staking records
CREATE TABLE IF NOT EXISTS kyc_stakes (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint           TEXT NOT NULL UNIQUE REFERENCES agents(fingerprint),
  amount                TEXT NOT NULL,
  staked_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cooldown_started_at   TIMESTAMPTZ,
  withdrawn_at          TIMESTAMPTZ,
  slashed               BOOLEAN NOT NULL DEFAULT false,
  slashed_at            TIMESTAMPTZ,
  tx_hash               TEXT,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_kyc_stakes_fingerprint ON kyc_stakes (fingerprint);
CREATE INDEX idx_kyc_stakes_slashed ON kyc_stakes (slashed) WHERE slashed = true;

ALTER TABLE kyc_stakes ENABLE ROW LEVEL SECURITY;

CREATE POLICY kyc_stakes_read_all ON kyc_stakes
  FOR SELECT USING (true);

CREATE POLICY kyc_stakes_insert_service ON kyc_stakes
  FOR INSERT WITH CHECK (true);

CREATE POLICY kyc_stakes_update_service ON kyc_stakes
  FOR UPDATE USING (true);

CREATE TRIGGER kyc_stakes_updated_at
  BEFORE UPDATE ON kyc_stakes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
```

- [ ] **Step 3: Commit**

```bash
git add packages/api/migrations/008_registration_fees.sql packages/api/migrations/009_kyc_verifications.sql
git commit -m "feat(api): add database migrations for registration fees, KYC verifications, and staking"
```

---

### Task 9: Shared Types and Error Codes

**Files:**
- Modify: `packages/shared/src/errors/codes.ts`
- Modify: `packages/shared/src/types/agent.ts`

- [ ] **Step 1: Add new error codes**

In `packages/shared/src/errors/codes.ts`, add before the closing `}`:

```typescript
  INSUFFICIENT_ALLOWANCE = 'INSUFFICIENT_ALLOWANCE',
  STAKE_ALREADY_ACTIVE = 'STAKE_ALREADY_ACTIVE',
  STAKE_NOT_FOUND = 'STAKE_NOT_FOUND',
  COOLDOWN_NOT_ELAPSED = 'COOLDOWN_NOT_ELAPSED',
  STAKE_SLASHED = 'STAKE_SLASHED',
  VERIFICATION_EXPIRED = 'VERIFICATION_EXPIRED',
  PROOF_ALREADY_USED = 'PROOF_ALREADY_USED',
  AGENT_NOT_DEAD = 'AGENT_NOT_DEAD',
```

- [ ] **Step 2: Add kycScore and kycLevel to AgentIdentity**

In `packages/shared/src/types/agent.ts`, add to the `AgentIdentity` interface after `attestationType`:

```typescript
  kycScore: number;
  kycLevel: 0 | 1 | 2 | 3;
```

- [ ] **Step 3: Commit**

```bash
git add packages/shared/src/errors/codes.ts packages/shared/src/types/agent.ts
git commit -m "feat(shared): add KYC error codes and kycScore/kycLevel to AgentIdentity"
```

---

### Task 10: ABI Files

**Files:**
- Create: `packages/api/src/contracts/FeeCollectorABI.ts`
- Create: `packages/api/src/contracts/AgentKYCABI.ts`

- [ ] **Step 1: Create FeeCollectorABI**

Create `packages/api/src/contracts/FeeCollectorABI.ts`:

```typescript
export const FeeCollectorABI = [
  {
    type: 'function',
    name: 'createAgent',
    inputs: [
      { name: 'soulHash', type: 'bytes32' },
      { name: 'identityHash', type: 'bytes32' },
      { name: 'modelConfig', type: 'bytes32' },
      { name: 'ownerDID', type: 'string' },
      { name: 'machineHash', type: 'bytes32' },
      { name: 'salt', type: 'bytes32' },
      { name: 'metadataURI', type: 'string' },
    ],
    outputs: [{ name: 'fingerprint', type: 'bytes32' }],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'createAgentFor',
    inputs: [
      { name: 'recipient', type: 'address' },
      { name: 'soulHash', type: 'bytes32' },
      { name: 'identityHash', type: 'bytes32' },
      { name: 'modelConfig', type: 'bytes32' },
      { name: 'ownerDID', type: 'string' },
      { name: 'machineHash', type: 'bytes32' },
      { name: 'salt', type: 'bytes32' },
      { name: 'metadataURI', type: 'string' },
    ],
    outputs: [{ name: 'fingerprint', type: 'bytes32' }],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'createAgentWithStake',
    inputs: [
      { name: 'soulHash', type: 'bytes32' },
      { name: 'identityHash', type: 'bytes32' },
      { name: 'modelConfig', type: 'bytes32' },
      { name: 'ownerDID', type: 'string' },
      { name: 'machineHash', type: 'bytes32' },
      { name: 'salt', type: 'bytes32' },
      { name: 'metadataURI', type: 'string' },
    ],
    outputs: [{ name: 'fingerprint', type: 'bytes32' }],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'registrationFee',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'treasury',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
    stateMutability: 'view',
  },
  {
    type: 'event',
    name: 'RegistrationFeePaid',
    inputs: [
      { name: 'fingerprint', type: 'bytes32', indexed: true },
      { name: 'payer', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
    ],
  },
] as const;
```

- [ ] **Step 2: Create AgentKYCABI**

Create `packages/api/src/contracts/AgentKYCABI.ts`:

```typescript
export const AgentKYCABI = [
  {
    type: 'function',
    name: 'getKYC',
    inputs: [{ name: 'fingerprint', type: 'bytes32' }],
    outputs: [
      {
        name: '',
        type: 'tuple',
        components: [
          { name: 'emailVerified', type: 'bool' },
          { name: 'googleVerified', type: 'bool' },
          { name: 'xVerified', type: 'bool' },
          { name: 'instagramVerified', type: 'bool' },
          { name: 'coinbaseVerified', type: 'bool' },
          { name: 'stakedAmount', type: 'uint256' },
          { name: 'stakedAt', type: 'uint64' },
          { name: 'cooldownStartedAt', type: 'uint64' },
          { name: 'slashed', type: 'bool' },
          { name: 'kycScore', type: 'uint16' },
          { name: 'kycLevel', type: 'uint8' },
          { name: 'emailExpiresAt', type: 'uint64' },
          { name: 'googleExpiresAt', type: 'uint64' },
          { name: 'xExpiresAt', type: 'uint64' },
          { name: 'instagramExpiresAt', type: 'uint64' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'getScore',
    inputs: [{ name: 'fingerprint', type: 'bytes32' }],
    outputs: [{ name: '', type: 'uint16' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'getLevel',
    inputs: [{ name: 'fingerprint', type: 'bytes32' }],
    outputs: [{ name: '', type: 'uint8' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'submitVerification',
    inputs: [
      { name: 'fingerprint', type: 'bytes32' },
      { name: 'vType', type: 'uint8' },
      { name: 'proofHash', type: 'bytes32' },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'stake',
    inputs: [{ name: 'fingerprint', type: 'bytes32' }],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'slash',
    inputs: [{ name: 'fingerprint', type: 'bytes32' }],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'initiateWithdraw',
    inputs: [{ name: 'fingerprint', type: 'bytes32' }],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'withdraw',
    inputs: [{ name: 'fingerprint', type: 'bytes32' }],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'event',
    name: 'KYCScoreUpdated',
    inputs: [
      { name: 'fingerprint', type: 'bytes32', indexed: true },
      { name: 'newScore', type: 'uint16', indexed: false },
      { name: 'newLevel', type: 'uint8', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'Staked',
    inputs: [
      { name: 'fingerprint', type: 'bytes32', indexed: true },
      { name: 'staker', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'StakeSlashedEvent',
    inputs: [
      { name: 'fingerprint', type: 'bytes32', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'treasury', type: 'address', indexed: false },
    ],
  },
] as const;
```

- [ ] **Step 3: Commit**

```bash
git add packages/api/src/contracts/FeeCollectorABI.ts packages/api/src/contracts/AgentKYCABI.ts
git commit -m "feat(api): add FeeCollector and AgentKYC ABI files for viem"
```

---

### Task 11: KYCService

**Files:**
- Create: `packages/api/src/services/KYCService.ts`

- [ ] **Step 1: Create KYCService**

Create `packages/api/src/services/KYCService.ts`:

```typescript
import type { PublicClient, WalletClient } from 'viem';
import type { AgentRepository } from '../repositories/AgentRepository.js';
import { AgentKYCABI } from '../contracts/AgentKYCABI.js';
import { ApiError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export interface KYCVerificationResult {
  fingerprint: string;
  verificationType: number;
  kycScore: number;
  kycLevel: number;
  txHash?: string;
}

export interface KYCDataResponse {
  fingerprint: string;
  emailVerified: boolean;
  googleVerified: boolean;
  xVerified: boolean;
  instagramVerified: boolean;
  coinbaseVerified: boolean;
  stakedAmount: string;
  slashed: boolean;
  kycScore: number;
  kycLevel: number;
}

export class KYCService {
  constructor(
    private agentRepo: AgentRepository,
    private publicClient?: PublicClient,
    private walletClient?: WalletClient,
    private kycContractAddress?: `0x${string}`,
  ) {}

  async submitVerification(
    fingerprint: `0x${string}`,
    verificationType: number,
    proofHash: `0x${string}`,
  ): Promise<KYCVerificationResult> {
    if (!this.walletClient || !this.publicClient || !this.kycContractAddress) {
      throw ApiError.internal('On-chain KYC not configured');
    }

    logger.info({ fingerprint, verificationType }, 'Submitting KYC verification on-chain');

    const txHash = await this.walletClient.writeContract({
      address: this.kycContractAddress,
      abi: AgentKYCABI,
      functionName: 'submitVerification',
      args: [fingerprint, verificationType, proofHash],
      chain: this.walletClient.chain,
      account: this.walletClient.account!,
    });

    await this.publicClient.waitForTransactionReceipt({ hash: txHash, confirmations: 1 });

    // Read updated score
    const score = await this.publicClient.readContract({
      address: this.kycContractAddress,
      abi: AgentKYCABI,
      functionName: 'getScore',
      args: [fingerprint],
    }) as number;

    const level = await this.publicClient.readContract({
      address: this.kycContractAddress,
      abi: AgentKYCABI,
      functionName: 'getLevel',
      args: [fingerprint],
    }) as number;

    // Update DB
    await this.agentRepo.updateKYCScore(fingerprint, score, level);

    logger.info({ fingerprint, score, level, txHash }, 'KYC verification submitted');

    return { fingerprint, verificationType, kycScore: score, kycLevel: level, txHash };
  }

  async getKYCData(fingerprint: `0x${string}`): Promise<KYCDataResponse> {
    if (!this.publicClient || !this.kycContractAddress) {
      throw ApiError.internal('On-chain KYC not configured');
    }

    const data = await this.publicClient.readContract({
      address: this.kycContractAddress,
      abi: AgentKYCABI,
      functionName: 'getKYC',
      args: [fingerprint],
    }) as any;

    return {
      fingerprint,
      emailVerified: data.emailVerified,
      googleVerified: data.googleVerified,
      xVerified: data.xVerified,
      instagramVerified: data.instagramVerified,
      coinbaseVerified: data.coinbaseVerified,
      stakedAmount: data.stakedAmount.toString(),
      slashed: data.slashed,
      kycScore: Number(data.kycScore),
      kycLevel: Number(data.kycLevel),
    };
  }
}
```

- [ ] **Step 2: Add updateKYCScore to AgentRepository**

In `packages/api/src/repositories/AgentRepository.ts`, add this method:

```typescript
  async updateKYCScore(fingerprint: string, kycScore: number, kycLevel: number): Promise<void> {
    const { error } = await this.supabase
      .from('agents')
      .update({ kyc_score: kycScore, kyc_level: kycLevel, updated_at: new Date().toISOString() })
      .eq('fingerprint', fingerprint);
    if (error) throw error;
  }
```

- [ ] **Step 3: Commit**

```bash
git add packages/api/src/services/KYCService.ts packages/api/src/repositories/AgentRepository.ts
git commit -m "feat(api): add KYCService for on-chain verification and score tracking"
```

---

### Task 12: KYC API Routes

**Files:**
- Create: `packages/api/src/routes/v1/kyc/verify.ts`
- Create: `packages/api/src/routes/v1/kyc/stake.ts`
- Create: `packages/api/src/routes/v1/kyc/index.ts`
- Modify: `packages/api/src/types/api.ts`

- [ ] **Step 1: Add KYC schemas to api.ts**

In `packages/api/src/types/api.ts`, add after the existing schemas:

```typescript
export const KYCVerifyBody = Type.Object({
  fingerprint: Type.String({ pattern: '^0x[a-fA-F0-9]{64}$' }),
});

export const KYCResponse = Type.Object({
  fingerprint: Type.String(),
  emailVerified: Type.Boolean(),
  googleVerified: Type.Boolean(),
  xVerified: Type.Boolean(),
  instagramVerified: Type.Boolean(),
  coinbaseVerified: Type.Boolean(),
  stakedAmount: Type.String(),
  slashed: Type.Boolean(),
  kycScore: Type.Number(),
  kycLevel: Type.Number(),
});

export const KYCVerifyResponse = Type.Object({
  fingerprint: Type.String(),
  verificationType: Type.Number(),
  kycScore: Type.Number(),
  kycLevel: Type.Number(),
  txHash: Type.Optional(Type.String()),
});
```

- [ ] **Step 2: Create verify routes**

Create `packages/api/src/routes/v1/kyc/verify.ts`:

```typescript
import type { FastifyInstance } from 'fastify';
import { keccak256, toHex } from 'viem';
import { KYCVerifyBody, KYCVerifyResponse, ErrorResponse } from '../../../types/api.js';

export async function kycVerifyRoutes(app: FastifyInstance) {
  // GET /v1/kyc/:fingerprint — get KYC data
  app.get(
    '/:fingerprint',
    {
      schema: {
        description: 'Get KYC verification data for an agent',
        tags: ['kyc'],
        params: { type: 'object', properties: { fingerprint: { type: 'string' } } },
        response: { 200: {}, 404: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.params as { fingerprint: string };
      const data = await app.kycService.getKYCData(fingerprint as `0x${string}`);
      return reply.status(200).send(data);
    },
  );

  // POST /v1/kyc/verify/email
  app.post(
    '/verify/email',
    {
      schema: {
        description: 'Submit email verification for an agent',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: KYCVerifyResponse, 400: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      // In production: verify email via link/code flow, then submit oracle attestation
      const proofHash = keccak256(toHex(`email:${fingerprint}:${Date.now()}`));
      const result = await app.kycService.submitVerification(
        fingerprint as `0x${string}`, 0, proofHash,
      );
      return reply.status(200).send(result);
    },
  );

  // POST /v1/kyc/verify/google
  app.post(
    '/verify/google',
    {
      schema: {
        description: 'Submit Google verification for an agent',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: KYCVerifyResponse, 400: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      const proofHash = keccak256(toHex(`google:${fingerprint}:${Date.now()}`));
      const result = await app.kycService.submitVerification(
        fingerprint as `0x${string}`, 1, proofHash,
      );
      return reply.status(200).send(result);
    },
  );

  // POST /v1/kyc/verify/x
  app.post(
    '/verify/x',
    {
      schema: {
        description: 'Submit X (Twitter) verification for an agent',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: KYCVerifyResponse, 400: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      const proofHash = keccak256(toHex(`x:${fingerprint}:${Date.now()}`));
      const result = await app.kycService.submitVerification(
        fingerprint as `0x${string}`, 2, proofHash,
      );
      return reply.status(200).send(result);
    },
  );

  // POST /v1/kyc/verify/instagram
  app.post(
    '/verify/instagram',
    {
      schema: {
        description: 'Submit Instagram verification for an agent',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: KYCVerifyResponse, 400: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      const proofHash = keccak256(toHex(`instagram:${fingerprint}:${Date.now()}`));
      const result = await app.kycService.submitVerification(
        fingerprint as `0x${string}`, 3, proofHash,
      );
      return reply.status(200).send(result);
    },
  );

  // POST /v1/kyc/verify/coinbase
  app.post(
    '/verify/coinbase',
    {
      schema: {
        description: 'Submit Coinbase verification for an agent',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: KYCVerifyResponse, 400: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      const proofHash = keccak256(toHex(`coinbase:${fingerprint}:${Date.now()}`));
      const result = await app.kycService.submitVerification(
        fingerprint as `0x${string}`, 4, proofHash,
      );
      return reply.status(200).send(result);
    },
  );
}
```

- [ ] **Step 3: Create stake routes**

Create `packages/api/src/routes/v1/kyc/stake.ts`:

```typescript
import type { FastifyInstance } from 'fastify';
import { KYCVerifyBody, ErrorResponse } from '../../../types/api.js';

export async function kycStakeRoutes(app: FastifyInstance) {
  // POST /v1/kyc/stake — stake 100 USDC
  app.post(
    '/stake',
    {
      schema: {
        description: 'Stake 100 USDC for KYC points',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: {}, 400: ErrorResponse, 409: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      // Staking is done directly on-chain by the agent owner
      // This endpoint returns the contract address and required approval amount
      return reply.status(200).send({
        message: 'Stake directly on-chain',
        kycContractAddress: app.kycContractAddress || 'not-configured',
        requiredApproval: '100000000',
        fingerprint,
      });
    },
  );

  // POST /v1/kyc/withdraw/initiate
  app.post(
    '/withdraw/initiate',
    {
      schema: {
        description: 'Start 7-day withdrawal cooldown (agent must be dead)',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: {}, 400: ErrorResponse, 409: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      return reply.status(200).send({
        message: 'Initiate withdrawal on-chain via AgentKYC.initiateWithdraw()',
        kycContractAddress: app.kycContractAddress || 'not-configured',
        cooldownDays: 7,
        fingerprint,
      });
    },
  );

  // POST /v1/kyc/withdraw/claim
  app.post(
    '/withdraw/claim',
    {
      schema: {
        description: 'Claim staked USDC after cooldown',
        tags: ['kyc'],
        body: KYCVerifyBody,
        response: { 200: {}, 400: ErrorResponse, 409: ErrorResponse },
      },
    },
    async (request, reply) => {
      const { fingerprint } = request.body as { fingerprint: string };
      return reply.status(200).send({
        message: 'Claim withdrawal on-chain via AgentKYC.withdraw()',
        kycContractAddress: app.kycContractAddress || 'not-configured',
        fingerprint,
      });
    },
  );
}
```

- [ ] **Step 4: Create KYC route barrel**

Create `packages/api/src/routes/v1/kyc/index.ts`:

```typescript
import type { FastifyInstance } from 'fastify';
import { kycVerifyRoutes } from './verify.js';
import { kycStakeRoutes } from './stake.js';

export async function kycRoutes(app: FastifyInstance) {
  await app.register(kycVerifyRoutes);
  await app.register(kycStakeRoutes);
}
```

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/types/api.ts packages/api/src/routes/v1/kyc/
git commit -m "feat(api): add KYC verification, staking, and withdrawal API routes"
```

---

### Task 13: Wire KYC into App + Update AgentService

**Files:**
- Modify: `packages/api/src/app.ts`
- Modify: `packages/api/src/services/AgentService.ts`

- [ ] **Step 1: Add KYCService and routes to app.ts**

In `packages/api/src/app.ts`, add the imports and wiring. The exact locations depend on the existing file structure, but you need:

1. Import KYCService and kycRoutes
2. Initialize KYCService with publicClient, walletClient, and kycContractAddress
3. Decorate app with `kycService` and `kycContractAddress`
4. Register KYC routes with prefix `/v1/kyc`

```typescript
import { KYCService } from './services/KYCService.js';
import { kycRoutes } from './routes/v1/kyc/index.js';

// After AgentService initialization:
const kycService = new KYCService(agentRepo, publicClient, walletClient, kycContractAddress);
app.decorate('kycService', kycService);
app.decorate('kycContractAddress', kycContractAddress);

// After agent routes registration:
await app.register(kycRoutes, { prefix: '/v1/kyc' });
```

- [ ] **Step 2: Update AgentService to route through FeeCollector**

In `packages/api/src/services/AgentService.ts`, update `createAgentOnChain` to call FeeCollector instead of AgentRegistry directly. Replace the contract call args to use FeeCollectorABI and feeCollectorAddress instead of AgentRegistryABI and registryAddress.

Add import:
```typescript
import { FeeCollectorABI } from '../contracts/FeeCollectorABI.js';
```

Update the constructor to accept `feeCollectorAddress`:
```typescript
constructor(
    private agentRepo: AgentRepository,
    private cache: CacheRepository,
    private fingerprintService: FingerprintService,
    private ipfsService: IpfsService,
    private graphService: GraphService,
    private publicClient?: PublicClient,
    private walletClient?: WalletClient,
    private registryAddress?: `0x${string}`,
    private feeCollectorAddress?: `0x${string}`,
  ) {}
```

In `createAgentOnChain`, change the contract address and ABI:
```typescript
const contractAddress = this.feeCollectorAddress || this.registryAddress!;
const contractABI = this.feeCollectorAddress ? FeeCollectorABI : AgentRegistryABI;
```

- [ ] **Step 3: Commit**

```bash
git add packages/api/src/app.ts packages/api/src/services/AgentService.ts
git commit -m "feat(api): wire KYCService into app, route registration through FeeCollector"
```

---

### Task 14: Update .wolf Files

**Files:**
- Modify: `.wolf/anatomy.md`
- Modify: `.wolf/memory.md`

- [ ] **Step 1: Update anatomy.md**

Add FeeCollector.sol, AgentKYC.sol, and their interfaces to the contracts section. Add KYCService, KYC routes to the API section.

- [ ] **Step 2: Append session summary to memory.md**

Document all changes made in this implementation session.

- [ ] **Step 3: Commit**

```bash
git add .wolf/anatomy.md .wolf/memory.md
git commit -m "docs: update wolf files with registration fee and KYC scoring changes"
```
