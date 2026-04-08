// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IAgentReputation
/// @notice Interface for the Agent Reputation system — manages reputation scores
interface IAgentReputation {
    /// @notice Get the raw reputation score for an agent
    /// @param fingerprint The agent's fingerprint
    /// @return score The raw reputation score
    function getScore(bytes32 fingerprint) external view returns (uint256 score);

    /// @notice Update a single metric for an agent's reputation
    /// @param fingerprint The agent's fingerprint
    /// @param metricId The metric to update (0-5)
    /// @param value The new metric value
    function updateScore(bytes32 fingerprint, uint256 metricId, uint256 value) external;

    /// @notice Batch update metrics for multiple agents
    /// @param fingerprints Array of agent fingerprints
    /// @param metricIds Array of metric IDs
    /// @param values Array of new values
    function batchUpdate(bytes32[] calldata fingerprints, uint256[] calldata metricIds, uint256[] calldata values)
        external;

    /// @notice Get the decayed reputation score for an agent
    /// @param fingerprint The agent's fingerprint
    /// @return score The decayed reputation score
    function getDecayedScore(bytes32 fingerprint) external view returns (uint256 score);
}
