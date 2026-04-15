// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IDisputeCouncil} from "../interfaces/IDisputeCouncil.sol";
import {IAgentReputation} from "../interfaces/IAgentReputation.sol";
import {IAgentLifecycle} from "../interfaces/IAgentLifecycle.sol";
import {IMachineRegistry} from "../interfaces/IMachineRegistry.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Constants} from "../utils/Constants.sol";
import {Errors} from "../utils/Errors.sol";
import {Events} from "../utils/Events.sol";

/// @title DisputeCouncil
/// @notice 7-member elected council for fast dispute resolution of agent suspensions and machine bans
/// @dev Council members must be agent operators with reputation >= 500. Elected via Governor proposals.
contract DisputeCouncil is AccessControl, IDisputeCouncil {
    IAgentReputation public agentReputation;
    IAgentLifecycle public agentLifecycle;
    IMachineRegistry public machineRegistry;
    IERC20 public aipToken;
    address public treasury;

    uint256 public nextDisputeId = 1;

    mapping(uint256 => Dispute) internal _disputes;
    mapping(uint256 => mapping(address => bool)) public hasVoted;
    mapping(uint256 => bool) public isEmergency;
    mapping(uint256 => uint256) public emergencyRatifications;
    mapping(uint256 => uint256) public emergencyDeadline;

    address[] internal _memberAddresses;
    mapping(address => CouncilMember) internal _members;
    mapping(address => bool) public isActiveMember;

    constructor(
        address _agentReputation,
        address _agentLifecycle,
        address _machineRegistry,
        address _aipToken,
        address _treasury
    ) {
        if (_agentReputation == address(0)) revert Errors.ZeroAddress();
        if (_agentLifecycle == address(0)) revert Errors.ZeroAddress();
        if (_machineRegistry == address(0)) revert Errors.ZeroAddress();
        if (_aipToken == address(0)) revert Errors.ZeroAddress();
        if (_treasury == address(0)) revert Errors.ZeroAddress();

        agentReputation = IAgentReputation(_agentReputation);
        agentLifecycle = IAgentLifecycle(_agentLifecycle);
        machineRegistry = IMachineRegistry(_machineRegistry);
        aipToken = IERC20(_aipToken);
        treasury = _treasury;

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    // ──────────────────────────────────────────────
    // Council Management (called via Governor/Admin)
    // ──────────────────────────────────────────────

    /// @notice Elect a new council member (must have agent with rep >= 500)
    /// @param member Address of the new council member
    /// @param agentFingerprint The member's agent fingerprint (for reputation check)
    function electMember(address member, bytes32 agentFingerprint) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (isActiveMember[member]) revert Errors.CouncilSeatOccupied(member);
        if (_getActiveCount() >= Constants.COUNCIL_SIZE) revert Errors.CouncilFull();

        uint256 score = agentReputation.getDecayedScore(agentFingerprint);
        if (score < Constants.MIN_COUNCIL_REPUTATION) {
            revert Errors.InsufficientReputation(member, score, Constants.MIN_COUNCIL_REPUTATION);
        }

        uint256 termEnd = block.timestamp + Constants.COUNCIL_TERM_LENGTH;

        _members[member] = CouncilMember({
            addr: member,
            agentFingerprint: agentFingerprint,
            termEnd: termEnd,
            missedDisputes: 0
        });
        _memberAddresses.push(member);
        isActiveMember[member] = true;

        _grantRole(Constants.COUNCIL_ROLE, member);

        emit Events.CouncilMemberElected(member, agentFingerprint, termEnd);
    }

    /// @notice Remove a council member
    /// @param member Address to remove
    /// @param reason Reason for removal
    function removeMember(address member, string calldata reason) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (!isActiveMember[member]) revert Errors.CouncilMemberNotFound(member);
        _removeMember(member, reason);
    }

    // ──────────────────────────────────────────────
    // Dispute Resolution
    // ──────────────────────────────────────────────

    /// @inheritdoc IDisputeCouncil
    function openDispute(bytes32 subject, DisputeType disputeType) external {
        bool transferred = aipToken.transferFrom(msg.sender, address(this), Constants.DISPUTE_BOND);
        require(transferred, "Bond transfer failed");

        uint256 disputeId = nextDisputeId++;

        _disputes[disputeId] = Dispute({
            id: disputeId,
            opener: msg.sender,
            subject: subject,
            disputeType: disputeType,
            status: DisputeStatus.Open,
            bond: Constants.DISPUTE_BOND,
            votesFor: 0,
            votesAgainst: 0,
            openedAt: block.timestamp,
            votingDeadline: block.timestamp + Constants.COUNCIL_VOTE_WINDOW
        });

        emit Events.DisputeOpened(disputeId, msg.sender, subject, uint8(disputeType), Constants.DISPUTE_BOND);
    }

    /// @inheritdoc IDisputeCouncil
    function vote(uint256 disputeId, bool support) external onlyRole(Constants.COUNCIL_ROLE) {
        Dispute storage d = _disputes[disputeId];
        if (d.id == 0) revert Errors.DisputeNotFound(disputeId);
        if (d.status != DisputeStatus.Open) revert Errors.DisputeAlreadyResolved(disputeId);
        if (block.timestamp > d.votingDeadline) revert Errors.DisputeVotingClosed(disputeId);
        if (hasVoted[disputeId][msg.sender]) revert Errors.AlreadyVoted(disputeId, msg.sender);

        CouncilMember storage member = _members[msg.sender];
        if (block.timestamp > member.termEnd) revert Errors.CouncilTermExpired(msg.sender);

        hasVoted[disputeId][msg.sender] = true;

        if (support) {
            d.votesFor++;
        } else {
            d.votesAgainst++;
        }

        emit Events.CouncilVoteCast(disputeId, msg.sender, support);
    }

    /// @inheritdoc IDisputeCouncil
    function resolveDispute(uint256 disputeId) external {
        Dispute storage d = _disputes[disputeId];
        if (d.id == 0) revert Errors.DisputeNotFound(disputeId);
        if (d.status != DisputeStatus.Open) revert Errors.DisputeAlreadyResolved(disputeId);
        if (block.timestamp <= d.votingDeadline) revert Errors.DisputeVotingOpen(disputeId);

        _trackMissedVotes(disputeId);

        bool approved = d.votesFor >= Constants.COUNCIL_QUORUM;

        if (approved) {
            d.status = DisputeStatus.Approved;
            _executeDisputeResolution(d);
            aipToken.transfer(d.opener, d.bond);
            emit Events.DisputeBondRefunded(disputeId, d.opener, d.bond);
        } else {
            d.status = DisputeStatus.Rejected;
            aipToken.transfer(treasury, d.bond);
            emit Events.DisputeBondForfeited(disputeId, d.bond);
        }

        emit Events.CouncilDisputeResolved(disputeId, approved);
    }

    /// @inheritdoc IDisputeCouncil
    function appealToGovernor(uint256 disputeId) external {
        Dispute storage d = _disputes[disputeId];
        if (d.id == 0) revert Errors.DisputeNotFound(disputeId);
        if (d.status != DisputeStatus.Rejected) revert Errors.AppealNotEligible(disputeId);
        if (msg.sender != d.opener) revert Errors.NotDisputeSubject(disputeId, msg.sender);
        if (block.timestamp > d.openedAt + Constants.APPEAL_WINDOW) {
            revert Errors.AppealWindowExpired(d.subject);
        }

        d.status = DisputeStatus.Appealed;
        emit Events.DisputeAppealed(disputeId);
    }

    // ──────────────────────────────────────────────
    // Emergency Suspension
    // ──────────────────────────────────────────────

    /// @inheritdoc IDisputeCouncil
    function emergencySuspend(bytes32 fingerprint, string calldata reason)
        external
        onlyRole(Constants.COUNCIL_ROLE)
    {
        CouncilMember storage member = _members[msg.sender];
        if (block.timestamp > member.termEnd) revert Errors.CouncilTermExpired(msg.sender);

        agentLifecycle.suspend(fingerprint, reason);

        uint256 disputeId = nextDisputeId++;
        _disputes[disputeId] = Dispute({
            id: disputeId,
            opener: msg.sender,
            subject: fingerprint,
            disputeType: DisputeType.AgentSuspension,
            status: DisputeStatus.Open,
            bond: 0,
            votesFor: 1,
            votesAgainst: 0,
            openedAt: block.timestamp,
            votingDeadline: block.timestamp + Constants.EMERGENCY_RATIFY_WINDOW
        });
        isEmergency[disputeId] = true;
        emergencyDeadline[disputeId] = block.timestamp + Constants.EMERGENCY_RATIFY_WINDOW;
        hasVoted[disputeId][msg.sender] = true;

        emit Events.EmergencySuspension(disputeId, fingerprint, msg.sender);
    }

    /// @inheritdoc IDisputeCouncil
    function ratifyEmergency(uint256 disputeId) external onlyRole(Constants.COUNCIL_ROLE) {
        if (!isEmergency[disputeId]) revert Errors.DisputeNotFound(disputeId);
        Dispute storage d = _disputes[disputeId];
        if (d.status != DisputeStatus.Open) revert Errors.DisputeAlreadyResolved(disputeId);
        if (block.timestamp > emergencyDeadline[disputeId]) revert Errors.EmergencyWindowExpired(disputeId);
        if (hasVoted[disputeId][msg.sender]) revert Errors.AlreadyVoted(disputeId, msg.sender);

        hasVoted[disputeId][msg.sender] = true;
        d.votesFor++;

        if (d.votesFor >= Constants.COUNCIL_QUORUM) {
            d.status = DisputeStatus.Approved;
            emit Events.EmergencyRatified(disputeId);
        }

        emit Events.CouncilVoteCast(disputeId, msg.sender, true);
    }

    /// @inheritdoc IDisputeCouncil
    function revertEmergency(uint256 disputeId) external {
        if (!isEmergency[disputeId]) revert Errors.DisputeNotFound(disputeId);
        Dispute storage d = _disputes[disputeId];
        if (d.status != DisputeStatus.Open) revert Errors.DisputeAlreadyResolved(disputeId);
        if (block.timestamp <= emergencyDeadline[disputeId]) revert Errors.EmergencyWindowExpired(disputeId);
        if (d.votesFor >= Constants.COUNCIL_QUORUM) revert Errors.EmergencyNotRatified(disputeId);

        d.status = DisputeStatus.Rejected;
        agentLifecycle.unsuspend(d.subject);

        emit Events.EmergencyReverted(disputeId);
    }

    // ──────────────────────────────────────────────
    // View Functions
    // ──────────────────────────────────────────────

    /// @inheritdoc IDisputeCouncil
    function getDispute(uint256 disputeId) external view returns (Dispute memory) {
        if (_disputes[disputeId].id == 0) revert Errors.DisputeNotFound(disputeId);
        return _disputes[disputeId];
    }

    /// @inheritdoc IDisputeCouncil
    function getCouncilMembers() external view returns (CouncilMember[] memory) {
        uint256 activeCount = _getActiveCount();
        CouncilMember[] memory members = new CouncilMember[](activeCount);
        uint256 idx;
        for (uint256 i; i < _memberAddresses.length; i++) {
            if (isActiveMember[_memberAddresses[i]]) {
                members[idx++] = _members[_memberAddresses[i]];
            }
        }
        return members;
    }

    /// @inheritdoc IDisputeCouncil
    function getActiveCouncilCount() external view returns (uint256) {
        return _getActiveCount();
    }

    // ──────────────────────────────────────────────
    // Internal
    // ──────────────────────────────────────────────

    function _executeDisputeResolution(Dispute storage d) internal {
        if (d.disputeType == DisputeType.AgentSuspension) {
            agentLifecycle.unsuspend(d.subject);
        } else if (d.disputeType == DisputeType.MachineBan) {
            machineRegistry.unbanMachine(d.subject);
        }
    }

    function _trackMissedVotes(uint256 disputeId) internal {
        for (uint256 i; i < _memberAddresses.length; i++) {
            address memberAddr = _memberAddresses[i];
            if (isActiveMember[memberAddr] && !hasVoted[disputeId][memberAddr]) {
                _members[memberAddr].missedDisputes++;
                if (_members[memberAddr].missedDisputes >= Constants.COUNCIL_MAX_MISSED_DISPUTES) {
                    _removeMember(memberAddr, "Inactivity: missed 3 consecutive disputes");
                }
            }
        }
        for (uint256 i; i < _memberAddresses.length; i++) {
            address memberAddr = _memberAddresses[i];
            if (isActiveMember[memberAddr] && hasVoted[disputeId][memberAddr]) {
                _members[memberAddr].missedDisputes = 0;
            }
        }
    }

    function _removeMember(address member, string memory reason) internal {
        isActiveMember[member] = false;
        _revokeRole(Constants.COUNCIL_ROLE, member);
        emit Events.CouncilMemberRemoved(member, reason);
    }

    function _getActiveCount() internal view returns (uint256 count) {
        for (uint256 i; i < _memberAddresses.length; i++) {
            if (isActiveMember[_memberAddresses[i]]) count++;
        }
    }
}
