// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IAgentIdentity
/// @notice Interface for the Agent Identity store — manages agent fingerprint data
interface IAgentIdentity {
    /// @notice Struct containing all identity data for an agent
    struct AgentData {
        bytes32 fingerprint;
        bytes32 soulHash;
        bytes32 identityHash;
        bytes32 modelConfig;
        uint64 createdAt;
        uint8 state;
        address tbaAddress;
        string ownerDID;
        string metadataURI;
    }

    /// @notice Store a new agent fingerprint and its associated data
    /// @param fingerprint The agent's unique fingerprint
    /// @param soulHash Hash of the agent's soul
    /// @param identityHash Hash of the agent's identity parameters
    /// @param modelConfig Hash of the model configuration
    /// @param ownerDID Decentralized Identifier of the owner
    /// @param tbaAddress Token Bound Account address
    /// @param metadataURI URI pointing to the agent's metadata
    function storeFingerprint(
        bytes32 fingerprint,
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        address tbaAddress,
        string calldata metadataURI
    ) external;

    /// @notice Verify that a fingerprint exists and return its data
    /// @param fingerprint The fingerprint to verify
    /// @return exists True if the fingerprint exists
    /// @return data The agent's identity data
    function verifyFingerprint(bytes32 fingerprint) external view returns (bool exists, AgentData memory data);

    /// @notice Resolve the DID for a given fingerprint
    /// @param fingerprint The agent's fingerprint
    /// @return did The owner's DID string
    function resolveDID(bytes32 fingerprint) external view returns (string memory did);

    /// @notice Get the Token Bound Account address for a given fingerprint
    /// @param fingerprint The agent's fingerprint
    /// @return tba The TBA address
    function getTBA(bytes32 fingerprint) external view returns (address tba);

    /// @notice Get the full agent data for a fingerprint
    /// @param fingerprint The agent's fingerprint
    /// @return data The agent's identity data
    function getAgent(bytes32 fingerprint) external view returns (AgentData memory data);

    /// @notice Check if an agent exists
    /// @param fingerprint The agent's fingerprint
    /// @return True if the agent exists
    function agentExists(bytes32 fingerprint) external view returns (bool);

    /// @notice Update the metadata URI for an agent
    /// @param fingerprint The agent's fingerprint
    /// @param newURI The new metadata URI
    function setMetadataURI(bytes32 fingerprint, string calldata newURI) external;

    /// @notice Update the state of an agent
    /// @param fingerprint The agent's fingerprint
    /// @param newState The new state value
    function setState(bytes32 fingerprint, uint8 newState) external;
}
