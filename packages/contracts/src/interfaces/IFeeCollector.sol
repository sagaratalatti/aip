// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IFeeCollector
/// @notice Interface for the registration fee collector — wraps AgentRegistry with USDC payment
interface IFeeCollector {
    /// @notice Create an agent after collecting the registration fee
    function createAgent(
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint);

    /// @notice Create an agent for a recipient after collecting the registration fee
    function createAgentFor(
        address recipient,
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint);

    /// @notice Create an agent and stake in one transaction (fee + stake = 110 USDC)
    function createAgentWithStake(
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint);

    /// @notice Create an agent for a recipient and stake in one transaction
    function createAgentForWithStake(
        address recipient,
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint);

    /// @notice Update the registration fee
    function setRegistrationFee(uint256 newFee) external;

    /// @notice Update the treasury address
    function setTreasury(address newTreasury) external;

    /// @notice Withdraw all collected fees to the treasury
    function withdraw() external;

    /// @notice Withdraw a specific amount to the treasury
    function withdrawAmount(uint256 amount) external;

    /// @notice Get the current registration fee
    function registrationFee() external view returns (uint256);

    /// @notice Get the treasury address
    function treasury() external view returns (address);
}
