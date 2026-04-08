// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IAgentLifecycle
/// @notice Interface for the Agent Lifecycle manager — handles state transitions and disputes
interface IAgentLifecycle {
    /// @notice Get the current state of an agent
    /// @param fingerprint The agent's fingerprint
    /// @return state The current state (0=Active, 1=Inactive, 2=Suspended, 3=Dead)
    function getState(bytes32 fingerprint) external view returns (uint8 state);

    /// @notice Deactivate an agent due to inactivity
    /// @param fingerprint The agent's fingerprint
    /// @param reason Reason for deactivation
    function deactivate(bytes32 fingerprint, string calldata reason) external;

    /// @notice Reactivate a previously deactivated agent
    /// @param fingerprint The agent's fingerprint
    function reactivate(bytes32 fingerprint) external;

    /// @notice Suspend an agent (guardian action)
    /// @param fingerprint The agent's fingerprint
    /// @param reason Reason for suspension
    function suspend(bytes32 fingerprint, string calldata reason) external;

    /// @notice Unsuspend a previously suspended agent (governance action)
    /// @param fingerprint The agent's fingerprint
    function unsuspend(bytes32 fingerprint) external;

    /// @notice Permanently kill an agent
    /// @param fingerprint The agent's fingerprint
    /// @param reason Reason for killing
    function kill(bytes32 fingerprint, string calldata reason) external;

    /// @notice File a dispute against an agent
    /// @param fingerprint The agent's fingerprint
    /// @param evidenceURI URI pointing to the dispute evidence
    function fileDispute(bytes32 fingerprint, string calldata evidenceURI) external;
}
