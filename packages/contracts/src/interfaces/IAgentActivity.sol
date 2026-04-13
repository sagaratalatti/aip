// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IAgentActivity
/// @notice Interface for the Agent Activity tracker — logs interactions and authentication events
interface IAgentActivity {
    /// @notice Log an interaction between two agents
    /// @param fromAgent The initiating agent's fingerprint
    /// @param toAgent The receiving agent's fingerprint
    /// @param interactionHash Hash of the interaction data
    function logInteraction(bytes32 fromAgent, bytes32 toAgent, bytes32 interactionHash) external;

    /// @notice Log an authentication event (SIWA)
    /// @param agent The agent's fingerprint
    /// @param serviceDID DID of the service being authenticated to
    /// @param scope The authentication scope
    function logAuthentication(bytes32 agent, string calldata serviceDID, string calldata scope) external;

    /// @notice Log a spawning event (parent creates child agent)
    /// @param parentAgent The parent agent's fingerprint
    /// @param childAgent The child agent's fingerprint
    /// @param configHash Hash of the spawning configuration
    function logSpawning(bytes32 parentAgent, bytes32 childAgent, bytes32 configHash) external;

    /// @notice Get the last activity timestamp for an agent
    /// @param fingerprint The agent's fingerprint
    /// @return timestamp The last activity timestamp
    function getLastActivity(bytes32 fingerprint) external view returns (uint256 timestamp);

    /// @notice Get the total interaction count for an agent
    /// @param fingerprint The agent's fingerprint
    /// @return count The total number of interactions
    function getInteractionCount(bytes32 fingerprint) external view returns (uint256 count);
}
