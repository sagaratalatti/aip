// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AIPToken} from "../../src/core/AIPToken.sol";
import {AIPGovernor} from "../../src/governance/AIPGovernor.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {IGovernor} from "@openzeppelin/contracts/governance/IGovernor.sol";
import {Constants} from "../../src/utils/Constants.sol";

contract AIPGovernorTest is Test {
    AIPToken public token;
    AIPGovernor public governor;
    TimelockController public timelock;

    address public deployer = address(this);
    address public proposer = makeAddr("proposer");
    address public voter1 = makeAddr("voter1");
    address public voter2 = makeAddr("voter2");
    address public voter3 = makeAddr("voter3");

    MockTarget public target;

    function setUp() public {
        // Start at a known absolute block
        vm.roll(100);

        token = new AIPToken(deployer);

        address[] memory proposers = new address[](0);
        address[] memory executors = new address[](0);
        timelock = new TimelockController(
            Constants.TIMELOCK_MIN_DELAY,
            proposers,
            executors,
            deployer
        );

        governor = new AIPGovernor(token, timelock);

        timelock.grantRole(timelock.PROPOSER_ROLE(), address(governor));
        timelock.grantRole(timelock.EXECUTOR_ROLE(), address(governor));
        timelock.grantRole(timelock.CANCELLER_ROLE(), address(governor));

        target = new MockTarget();
        target.transferOwnership(address(timelock));

        token.transfer(proposer, 50_000e18);
        token.transfer(voter1, 4_000_000e18);
        token.transfer(voter2, 3_000_000e18);
        token.transfer(voter3, 1_000_000e18);

        vm.prank(proposer);
        token.delegate(proposer);
        vm.prank(voter1);
        token.delegate(voter1);
        vm.prank(voter2);
        token.delegate(voter2);
        vm.prank(voter3);
        token.delegate(voter3);

        // Advance to block 101 so checkpoint is in the past
        vm.roll(101);
    }

    // ──────────────────────────────────────────────
    // Configuration Tests
    // ──────────────────────────────────────────────

    function test_config_votingDelay() public view {
        assertEq(governor.votingDelay(), Constants.GOVERNOR_VOTING_DELAY);
    }

    function test_config_votingPeriod() public view {
        assertEq(governor.votingPeriod(), Constants.GOVERNOR_VOTING_PERIOD);
    }

    function test_config_proposalThreshold() public view {
        assertEq(governor.proposalThreshold(), Constants.GOVERNOR_PROPOSAL_THRESHOLD);
    }

    function test_config_quorum() public view {
        uint256 expectedQuorum = (token.totalSupply() * Constants.GOVERNOR_QUORUM_PERCENT) / 100;
        assertEq(governor.quorum(block.number - 1), expectedQuorum);
    }

    function test_config_name() public view {
        assertEq(governor.name(), "AIP Governor");
    }

    // ──────────────────────────────────────────────
    // Proposal Lifecycle Tests
    // ──────────────────────────────────────────────

    function test_propose_succeeds() public {
        (address[] memory targets, uint256[] memory values, bytes[] memory calldatas) = _buildProposal(42);

        vm.prank(proposer);
        uint256 proposalId = governor.propose(targets, values, calldatas, "Set value to 42");

        assertEq(uint256(governor.state(proposalId)), uint256(IGovernor.ProposalState.Pending));
    }

    function test_propose_failsBelowThreshold() public {
        address tooSmall = makeAddr("tooSmall");
        token.transfer(tooSmall, 1000e18);
        vm.prank(tooSmall);
        token.delegate(tooSmall);
        vm.roll(102);

        (address[] memory targets, uint256[] memory values, bytes[] memory calldatas) = _buildProposal(42);

        vm.prank(tooSmall);
        vm.expectRevert();
        governor.propose(targets, values, calldatas, "Should fail");
    }

    function test_fullLifecycle_propose_vote_queue_execute() public {
        (address[] memory targets, uint256[] memory values, bytes[] memory calldatas) = _buildProposal(42);

        vm.prank(proposer);
        uint256 proposalId = governor.propose(targets, values, calldatas, "Set value to 42");

        // Advance past voting delay
        vm.roll(101 + Constants.GOVERNOR_VOTING_DELAY + 1);
        assertEq(uint256(governor.state(proposalId)), uint256(IGovernor.ProposalState.Active));

        vm.prank(voter1);
        governor.castVote(proposalId, 1);
        vm.prank(voter2);
        governor.castVote(proposalId, 1);

        // Advance past voting period
        vm.roll(101 + Constants.GOVERNOR_VOTING_DELAY + 1 + Constants.GOVERNOR_VOTING_PERIOD + 1);
        assertEq(uint256(governor.state(proposalId)), uint256(IGovernor.ProposalState.Succeeded));

        governor.queue(targets, values, calldatas, keccak256("Set value to 42"));
        assertEq(uint256(governor.state(proposalId)), uint256(IGovernor.ProposalState.Queued));

        vm.warp(block.timestamp + Constants.TIMELOCK_MIN_DELAY + 1);

        governor.execute(targets, values, calldatas, keccak256("Set value to 42"));
        assertEq(uint256(governor.state(proposalId)), uint256(IGovernor.ProposalState.Executed));

        assertEq(target.value(), 42);
    }

    function test_vote_failsBeforeVotingDelay() public {
        (address[] memory targets, uint256[] memory values, bytes[] memory calldatas) = _buildProposal(42);

        vm.prank(proposer);
        uint256 proposalId = governor.propose(targets, values, calldatas, "Set value to 42");

        vm.prank(voter1);
        vm.expectRevert();
        governor.castVote(proposalId, 1);
    }

    function test_proposal_failsWithoutQuorum() public {
        (address[] memory targets, uint256[] memory values, bytes[] memory calldatas) = _buildProposal(42);

        vm.prank(proposer);
        uint256 proposalId = governor.propose(targets, values, calldatas, "Set value to 42");

        vm.roll(101 + Constants.GOVERNOR_VOTING_DELAY + 1);

        vm.prank(voter3);
        governor.castVote(proposalId, 1);

        vm.roll(101 + Constants.GOVERNOR_VOTING_DELAY + 1 + Constants.GOVERNOR_VOTING_PERIOD + 1);
        assertEq(uint256(governor.state(proposalId)), uint256(IGovernor.ProposalState.Defeated));
    }

    function test_proposal_failsWithMajorityAgainst() public {
        (address[] memory targets, uint256[] memory values, bytes[] memory calldatas) = _buildProposal(42);

        vm.prank(proposer);
        uint256 proposalId = governor.propose(targets, values, calldatas, "Set value to 42");

        vm.roll(101 + Constants.GOVERNOR_VOTING_DELAY + 1);

        vm.prank(voter1);
        governor.castVote(proposalId, 0);
        vm.prank(voter2);
        governor.castVote(proposalId, 1);

        vm.roll(101 + Constants.GOVERNOR_VOTING_DELAY + 1 + Constants.GOVERNOR_VOTING_PERIOD + 1);
        assertEq(uint256(governor.state(proposalId)), uint256(IGovernor.ProposalState.Defeated));
    }

    function test_execute_failsBeforeTimelockDelay() public {
        (address[] memory targets, uint256[] memory values, bytes[] memory calldatas) = _buildProposal(42);

        vm.prank(proposer);
        uint256 proposalId = governor.propose(targets, values, calldatas, "Set value to 42");

        vm.roll(101 + Constants.GOVERNOR_VOTING_DELAY + 1);
        vm.prank(voter1);
        governor.castVote(proposalId, 1);
        vm.prank(voter2);
        governor.castVote(proposalId, 1);

        vm.roll(101 + Constants.GOVERNOR_VOTING_DELAY + 1 + Constants.GOVERNOR_VOTING_PERIOD + 1);
        governor.queue(targets, values, calldatas, keccak256("Set value to 42"));

        vm.expectRevert();
        governor.execute(targets, values, calldatas, keccak256("Set value to 42"));
    }

    // ──────────────────────────────────────────────
    // Helpers
    // ──────────────────────────────────────────────

    function _buildProposal(uint256 newValue)
        internal
        view
        returns (address[] memory targets, uint256[] memory values, bytes[] memory calldatas)
    {
        targets = new address[](1);
        targets[0] = address(target);

        values = new uint256[](1);
        values[0] = 0;

        calldatas = new bytes[](1);
        calldatas[0] = abi.encodeWithSelector(MockTarget.setValue.selector, newValue);
    }
}

/// @dev Simple mock contract owned by timelock, used as a proposal target
contract MockTarget {
    uint256 public value;
    address public owner;

    constructor() {
        owner = msg.sender;
    }

    function setValue(uint256 _value) external {
        require(msg.sender == owner, "Not owner");
        value = _value;
    }

    function transferOwnership(address newOwner) external {
        require(msg.sender == owner, "Not owner");
        owner = newOwner;
    }
}
