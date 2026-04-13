// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IAgentIdentity} from "./IAgentIdentity.sol";

/// @title IAgentRegistry
/// @notice Interface for the Agent Registry — the main entry point for creating and querying agents
interface IAgentRegistry {
    /// @notice Create a new agent identity
    /// @param soulHash Hash of the agent's soul (core personality/purpose)
    /// @param identityHash Hash of the agent's identity parameters
    /// @param modelConfig Hash of the model configuration
    /// @param ownerDID Decentralized Identifier of the owner
    /// @param salt Random salt for fingerprint uniqueness
    /// @param metadataURI URI pointing to the agent's metadata
    /// @return fingerprint The generated agent fingerprint
    function createAgent(
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint);

    /// @notice Create a new agent identity, minting the NFT to a specified address
    /// @param recipient The address that will own the NFT and control the TBA
    /// @param soulHash Hash of the agent's soul (core personality/purpose)
    /// @param identityHash Hash of the agent's identity parameters
    /// @param modelConfig Hash of the model configuration
    /// @param ownerDID Decentralized Identifier of the owner
    /// @param salt Random salt for fingerprint uniqueness
    /// @param metadataURI URI pointing to the agent's metadata
    /// @return fingerprint The generated agent fingerprint
    function createAgentFor(
        address recipient,
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint);

    /// @notice Get agent data by fingerprint
    /// @param fingerprint The agent's fingerprint
    /// @return data The agent's identity data
    function getAgent(bytes32 fingerprint) external view returns (IAgentIdentity.AgentData memory data);

    /// @notice Check if an agent exists
    /// @param fingerprint The agent's fingerprint
    /// @return True if the agent exists
    function agentExists(bytes32 fingerprint) external view returns (bool);

    /// @notice Get all agent fingerprints owned by an address
    /// @param owner The owner address
    /// @return fingerprints Array of fingerprints owned by the address
    function getAgentsByOwner(address owner) external view returns (bytes32[] memory fingerprints);

    /// @notice Update the metadata URI for an agent
    /// @param fingerprint The agent's fingerprint
    /// @param newURI The new metadata URI
    function setMetadataURI(bytes32 fingerprint, string calldata newURI) external;
}
