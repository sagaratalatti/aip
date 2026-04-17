// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IAgentRank
/// @notice Interface for the AgentRank system — PageRank-inspired trust scores via endorsement graph
interface IAgentRank {
    // --- Endorsement Management ---

    /// @notice Endorse another agent. Caller must own fromFingerprint NFT.
    /// @param fromFingerprint The endorser agent's fingerprint
    /// @param toFingerprint The endorsee agent's fingerprint
    function endorse(bytes32 fromFingerprint, bytes32 toFingerprint) external;

    /// @notice Revoke a previously given endorsement
    /// @param fromFingerprint The endorser agent's fingerprint
    /// @param toFingerprint The endorsee agent's fingerprint
    function revokeEndorsement(bytes32 fromFingerprint, bytes32 toFingerprint) external;

    // --- Read Endorsement Graph ---

    /// @notice Get all agents endorsed by a given agent (outgoing edges)
    /// @param fingerprint The endorser agent's fingerprint
    /// @return An array of endorsed agent fingerprints
    function getEndorsements(bytes32 fingerprint) external view returns (bytes32[] memory);

    /// @notice Get the number of incoming endorsements for an agent
    /// @param fingerprint The agent's fingerprint
    /// @return The count of agents endorsing this fingerprint
    function getIncomingEndorsementCount(bytes32 fingerprint) external view returns (uint256);

    /// @notice Check if one agent has endorsed another
    /// @param from The endorser's fingerprint
    /// @param to The endorsee's fingerprint
    /// @return True if from has endorsed to
    function hasEndorsed(bytes32 from, bytes32 to) external view returns (bool);

    // --- Rank Scores (Oracle-Committed) ---

    /// @notice Get the raw oracle-committed rank score (0-1000)
    /// @param fingerprint The agent's fingerprint
    /// @return The rank score
    function getRank(bytes32 fingerprint) external view returns (uint256);

    /// @notice Get the time-decayed rank score
    /// @param fingerprint The agent's fingerprint
    /// @return The decayed rank score
    function getDecayedRank(bytes32 fingerprint) external view returns (uint256);

    /// @notice Get the current rank epoch
    /// @return The current epoch number
    function getEpoch() external view returns (uint256);

    // --- Oracle Commit ---

    /// @notice Batch update rank scores. Oracle-only.
    /// @param fingerprints Array of agent fingerprints
    /// @param ranks Array of rank scores (0-1000)
    /// @param epoch The epoch number (must be > current epoch)
    function batchUpdateRanks(bytes32[] calldata fingerprints, uint256[] calldata ranks, uint256 epoch) external;

    // --- Governance ---

    /// @notice Update the maximum number of outgoing endorsements per agent
    /// @param newMax The new maximum
    function setMaxEndorsements(uint256 newMax) external;
}
