// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AgentIdentity} from "../../src/core/AgentIdentity.sol";
import {AgentActivity} from "../../src/core/AgentActivity.sol";
import {AgentLifecycle} from "../../src/core/AgentLifecycle.sol";
import {AgentReputation} from "../../src/core/AgentReputation.sol";
import {AgentRank} from "../../src/core/AgentRank.sol";
import {AgentRegistry} from "../../src/core/AgentRegistry.sol";
import {Constants} from "../../src/utils/Constants.sol";

/// @title TestSetup
/// @notice Base test contract that deploys all contracts and sets up roles
abstract contract TestSetup is Test {
    AgentIdentity public agentIdentity;
    AgentActivity public agentActivity;
    AgentLifecycle public agentLifecycle;
    AgentReputation public agentReputation;
    AgentRegistry public agentRegistry;
    AgentRank public agentRank;

    address public deployer = address(this);
    address public alice = makeAddr("alice");
    address public bob = makeAddr("bob");
    address public keeper = makeAddr("keeper");
    address public oracle = makeAddr("oracle");
    address public guardian = makeAddr("guardian");
    address public governance = makeAddr("governance");

    // Default test values
    bytes32 public constant DEFAULT_SOUL_HASH = keccak256("test-soul");
    bytes32 public constant DEFAULT_IDENTITY_HASH = keccak256("test-identity");
    bytes32 public constant DEFAULT_MODEL_CONFIG = keccak256("test-model-config");
    string public constant DEFAULT_OWNER_DID = "did:ethr:0x1234567890abcdef";
    bytes32 public constant DEFAULT_SALT = keccak256("test-salt");
    string public constant DEFAULT_METADATA_URI = "ipfs://QmTest123";

    function setUp() public virtual {
        // Deploy core contracts
        agentIdentity = new AgentIdentity();
        agentActivity = new AgentActivity(address(agentIdentity));
        agentLifecycle = new AgentLifecycle(address(agentIdentity), address(agentActivity));
        agentReputation = new AgentReputation(address(agentIdentity));

        // Deploy registry (no ERC-6551 registry in tests)
        agentRegistry = new AgentRegistry(
            address(agentIdentity),
            address(agentActivity),
            address(0), // no ERC-6551 registry
            address(0)  // no ERC-6551 implementation
        );

        // Deploy AgentRank
        agentRank = new AgentRank(address(agentIdentity), address(agentRegistry));

        // Grant REGISTRY_ROLE to AgentRegistry on AgentIdentity
        agentIdentity.grantRole(Constants.REGISTRY_ROLE, address(agentRegistry));

        // Grant REGISTRY_ROLE to AgentLifecycle on AgentIdentity (so it can setState)
        agentIdentity.grantRole(Constants.REGISTRY_ROLE, address(agentLifecycle));

        // Grant REGISTRY_ROLE to test contract on AgentActivity (for test interactions)
        agentActivity.grantRole(Constants.REGISTRY_ROLE, address(agentRegistry));

        // Set agent registry on lifecycle
        agentLifecycle.setAgentRegistry(address(agentRegistry));

        // Grant roles to test accounts
        agentLifecycle.grantRole(Constants.KEEPER_ROLE, keeper);
        agentLifecycle.grantRole(Constants.GUARDIAN_ROLE, guardian);
        agentLifecycle.grantRole(Constants.GOVERNANCE_ROLE, governance);
        agentReputation.grantRole(Constants.ORACLE_ROLE, oracle);

        // Grant governance role on registry
        agentRegistry.grantRole(Constants.GOVERNANCE_ROLE, governance);

        // Grant REGISTRAR_ROLE to deployer (test contract) so existing tests still work
        agentRegistry.grantRole(Constants.REGISTRAR_ROLE, deployer);

        // Grant oracle role on AgentRank
        agentRank.grantRole(Constants.ORACLE_ROLE, oracle);
        // Grant governance role on AgentRank
        agentRank.grantRole(Constants.GOVERNANCE_ROLE, governance);

        // Fund test accounts
        vm.deal(alice, 10 ether);
        vm.deal(bob, 10 ether);
    }

    /// @notice Helper to create an agent with default parameters
    /// @dev Deployer (which has REGISTRAR_ROLE) calls createAgentFor so owner receives the NFT
    function _createDefaultAgent(address owner) internal returns (bytes32 fingerprint) {
        fingerprint = agentRegistry.createAgentFor(
            owner, DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG, DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
    }

    /// @notice Helper to create an agent with a specific salt
    /// @dev Deployer (which has REGISTRAR_ROLE) calls createAgentFor so owner receives the NFT
    function _createAgentWithSalt(address owner, bytes32 salt) internal returns (bytes32 fingerprint) {
        fingerprint = agentRegistry.createAgentFor(
            owner, DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG, DEFAULT_OWNER_DID, salt, DEFAULT_METADATA_URI
        );
    }

    /// @notice Helper to create an agent with specific parameters
    /// @dev Deployer (which has REGISTRAR_ROLE) calls createAgentFor so owner receives the NFT
    function _createAgent(
        address owner,
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string memory ownerDID,
        bytes32 salt,
        string memory metadataURI
    ) internal returns (bytes32 fingerprint) {
        fingerprint = agentRegistry.createAgentFor(owner, soulHash, identityHash, modelConfig, ownerDID, salt, metadataURI);
    }
}
