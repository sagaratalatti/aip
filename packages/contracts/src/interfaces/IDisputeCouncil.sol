// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IDisputeCouncil
/// @notice Interface for the AIP Dispute Resolution Council
interface IDisputeCouncil {
    enum DisputeType {
        AgentSuspension,
        MachineBan
    }

    enum DisputeStatus {
        Open,
        Approved,
        Rejected,
        Appealed
    }

    struct Dispute {
        uint256 id;
        address opener;
        bytes32 subject;
        DisputeType disputeType;
        DisputeStatus status;
        uint256 bond;
        uint256 votesFor;
        uint256 votesAgainst;
        uint256 openedAt;
        uint256 votingDeadline;
    }

    struct CouncilMember {
        address addr;
        bytes32 agentFingerprint;
        uint256 termEnd;
        uint256 missedDisputes;
    }

    /// @notice Open a dispute for a suspended agent or banned machine
    /// @param subject The agent fingerprint or machine hash being disputed
    /// @param disputeType Whether this disputes an agent suspension or machine ban
    function openDispute(bytes32 subject, DisputeType disputeType) external;

    /// @notice Cast a vote on an open dispute (council members only)
    /// @param disputeId The dispute to vote on
    /// @param support True to approve (reinstate), false to reject
    function vote(uint256 disputeId, bool support) external;

    /// @notice Resolve a dispute after the voting window closes
    /// @param disputeId The dispute to resolve
    function resolveDispute(uint256 disputeId) external;

    /// @notice Appeal a rejected dispute to the full DAO Governor
    /// @param disputeId The dispute to appeal
    function appealToGovernor(uint256 disputeId) external;

    /// @notice Initiate an emergency suspension (single council member)
    /// @param fingerprint The agent to emergency-suspend
    /// @param reason Reason for the emergency
    function emergencySuspend(bytes32 fingerprint, string calldata reason) external;

    /// @notice Ratify an emergency suspension (council members)
    /// @param disputeId The emergency dispute to ratify
    function ratifyEmergency(uint256 disputeId) external;

    /// @notice Revert an unratified emergency suspension (anyone)
    /// @param disputeId The emergency dispute to revert
    function revertEmergency(uint256 disputeId) external;

    /// @notice Get dispute details
    /// @param disputeId The dispute ID
    /// @return dispute The dispute data
    function getDispute(uint256 disputeId) external view returns (Dispute memory dispute);

    /// @notice Get all current council members
    /// @return members Array of council member data
    function getCouncilMembers() external view returns (CouncilMember[] memory members);

    /// @notice Get the number of active council members
    /// @return count Number of active members
    function getActiveCouncilCount() external view returns (uint256 count);
}
