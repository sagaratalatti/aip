// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IMachineRegistry
/// @notice Interface for the Machine Registry — maps machine fingerprints to agents and enforces machine-level bans
interface IMachineRegistry {
    /// @notice Register an agent as running on a specific machine
    /// @param machineHash Hash of the host machine's hardware fingerprint
    /// @param fingerprint The agent's unique fingerprint
    function registerAgent(bytes32 machineHash, bytes32 fingerprint) external;

    /// @notice Ban a machine, preventing any new agents from registering on it
    /// @param machineHash Hash of the machine to ban
    /// @param reason Human-readable reason for the ban
    function banMachine(bytes32 machineHash, string calldata reason) external;

    /// @notice Unban a previously banned machine
    /// @param machineHash Hash of the machine to unban
    function unbanMachine(bytes32 machineHash) external;

    /// @notice Revert if the machine is banned
    /// @param machineHash Hash of the machine to check
    function requireNotBanned(bytes32 machineHash) external view;

    /// @notice Check if a machine is banned
    /// @param machineHash Hash of the machine
    /// @return True if the machine is banned
    function isBanned(bytes32 machineHash) external view returns (bool);

    /// @notice Get all agent fingerprints registered on a machine
    /// @param machineHash Hash of the machine
    /// @return fingerprints Array of agent fingerprints on this machine
    function getAgentsByMachine(bytes32 machineHash) external view returns (bytes32[] memory fingerprints);

    /// @notice Get the number of agents on a machine
    /// @param machineHash Hash of the machine
    /// @return count Number of agents
    function getAgentCount(bytes32 machineHash) external view returns (uint256 count);

    /// @notice Get the machine hash for a given agent
    /// @param fingerprint The agent's fingerprint
    /// @return machineHash The machine the agent is registered on
    function getMachineForAgent(bytes32 fingerprint) external view returns (bytes32 machineHash);

    /// @notice Update the maximum agents allowed per machine
    /// @param newMax The new maximum
    function setMaxAgentsPerMachine(uint256 newMax) external;
}
