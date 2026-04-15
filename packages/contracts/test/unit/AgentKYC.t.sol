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
            DEFAULT_OWNER_DID, DEFAULT_SALT, DEFAULT_METADATA_URI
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

    function test_allVerifications_scoreAccumulation() public {
        vm.startPrank(oracle);
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.EMAIL, keccak256("e1"));
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.GOOGLE, keccak256("g1"));
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.X, keccak256("x1"));
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.INSTAGRAM, keccak256("i1"));
        vm.stopPrank();

        // 50 + 100 + 100 + 100 = 350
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

    function test_allVerificationsAndStake_reachLevel2() public {
        vm.startPrank(oracle);
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.EMAIL, keccak256("e"));
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.GOOGLE, keccak256("g"));
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.X, keccak256("x"));
        agentKYC.submitVerification(testFingerprint, IAgentKYC.VerificationType.INSTAGRAM, keccak256("i"));
        vm.stopPrank();

        vm.startPrank(alice);
        usdc.approve(address(agentKYC), 100e6);
        agentKYC.stake(testFingerprint);
        vm.stopPrank();

        // 50 + 100 + 100 + 100 + 400 = 750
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
        assertEq(data.kycScore, 0);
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
        vm.startPrank(alice);
        usdc.approve(address(agentKYC), 100e6);
        agentKYC.stake(testFingerprint);
        vm.stopPrank();

        // Kill agent (governance can kill)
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

        vm.prank(governance);
        agentLifecycle.kill(testFingerprint, "test kill");

        vm.prank(alice);
        agentKYC.initiateWithdraw(testFingerprint);

        vm.prank(alice);
        vm.expectRevert();
        agentKYC.withdraw(testFingerprint);
    }

    function test_withdraw_revertsIfSlashed() public {
        vm.startPrank(alice);
        usdc.approve(address(agentKYC), 100e6);
        agentKYC.stake(testFingerprint);
        vm.stopPrank();

        vm.prank(guardian);
        agentKYC.slash(testFingerprint);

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

        vm.prank(governance);
        agentLifecycle.kill(testFingerprint, "test kill");

        vm.prank(alice);
        agentKYC.initiateWithdraw(testFingerprint);

        vm.prank(guardian);
        agentKYC.slash(testFingerprint);

        vm.warp(block.timestamp + 7 days + 1);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Errors.StakeSlashed.selector, testFingerprint));
        agentKYC.withdraw(testFingerprint);
    }
}
