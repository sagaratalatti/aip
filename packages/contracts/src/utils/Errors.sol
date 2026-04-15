// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

library Errors {
    error InvalidFingerprint();
    error InvalidDID();
    error InvalidSoulHash();
    error InvalidIdentityHash();
    error InvalidModelConfig();
    error InvalidSalt();
    error AgentNotFound(bytes32 fingerprint);
    error AgentAlreadyExists(bytes32 fingerprint);
    error TransferRestricted();
    error InvalidStateTransition(uint8 from, uint8 to);
    error AgentNotActive(bytes32 fingerprint);
    error AgentSuspended(bytes32 fingerprint);
    error AgentDead(bytes32 fingerprint);
    error UnauthorizedCaller();
    error ScoreOutOfRange(uint256 score);
    error InvalidMetricId(uint256 metricId);
    error DisputeAlreadyFiled(bytes32 fingerprint);
    error DisputeReviewPeriodActive(bytes32 fingerprint);
    error AppealWindowExpired(bytes32 fingerprint);
    error ZeroAddress();
    error InvalidMachineHash();
    error MachineBanned(bytes32 machineHash);
    error MaxAgentsPerMachineExceeded(bytes32 machineHash, uint256 maxAllowed);
    error NotCouncilMember(address caller);
    error CouncilFull();
    error CouncilTermExpired(address member);
    error InsufficientReputation(address candidate, uint256 score, uint256 required);
    error DisputeNotFound(uint256 disputeId);
    error DisputeAlreadyResolved(uint256 disputeId);
    error DisputeVotingClosed(uint256 disputeId);
    error DisputeVotingOpen(uint256 disputeId);
    error AlreadyVoted(uint256 disputeId, address member);
    error InsufficientBond(uint256 sent, uint256 required);
    error EmergencyNotRatified(uint256 disputeId);
    error EmergencyWindowExpired(uint256 disputeId);
    error NotDisputeSubject(uint256 disputeId, address caller);
    error CouncilSeatOccupied(address member);
    error CouncilMemberNotFound(address member);
    error AppealNotEligible(uint256 disputeId);
}
