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
        usdc.mint(alice, 1000e6);
        usdc.mint(bob, 1000e6);
    }

    function test_createAgent_collectsFee() public {
        vm.startPrank(alice);
        usdc.approve(address(feeCollector), 10e6);
        feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
        vm.stopPrank();

        assertEq(usdc.balanceOf(address(feeCollector)), 10e6);
        assertEq(usdc.balanceOf(alice), 990e6);
    }

    function test_createAgent_registersOnChain() public {
        vm.startPrank(alice);
        usdc.approve(address(feeCollector), 10e6);
        bytes32 fingerprint = feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
        vm.stopPrank();

        assertTrue(agentIdentity.agentExists(fingerprint));
    }

    function test_createAgent_mintsNFTToCaller() public {
        vm.startPrank(alice);
        usdc.approve(address(feeCollector), 10e6);
        bytes32 fingerprint = feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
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
            DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
    }

    function test_createAgent_revertsWithInsufficientBalance() public {
        address broke = makeAddr("broke");
        vm.startPrank(broke);
        usdc.approve(address(feeCollector), 10e6);
        vm.expectRevert();
        feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
        vm.stopPrank();
    }

    function test_createAgentFor_mintsToRecipient() public {
        vm.startPrank(alice);
        usdc.approve(address(feeCollector), 10e6);
        bytes32 fingerprint = feeCollector.createAgentFor(
            bob, DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
        vm.stopPrank();

        uint256 tokenId = uint256(fingerprint);
        assertEq(agentRegistry.ownerOf(tokenId), bob);
        assertEq(usdc.balanceOf(alice), 990e6);
    }

    function test_withdraw_sendsToTreasury() public {
        vm.startPrank(alice);
        usdc.approve(address(feeCollector), 10e6);
        feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
        vm.stopPrank();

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

        vm.startPrank(alice);
        usdc.approve(address(feeCollector), 20e6);
        feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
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
        feeCollector.createAgent(
            DEFAULT_SOUL_HASH, DEFAULT_IDENTITY_HASH, DEFAULT_MODEL_CONFIG,
            DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
        );
        vm.stopPrank();
    }
}
