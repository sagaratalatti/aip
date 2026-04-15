// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IAgentKYC
/// @notice Interface for agent KYC verification, scoring, and USDC staking
interface IAgentKYC {
    enum VerificationType {
        EMAIL,      // 0 — 50 pts
        GOOGLE,     // 1 — 100 pts
        X,          // 2 — 100 pts
        INSTAGRAM,  // 3 — 100 pts
        COINBASE    // 4 — 250 pts
    }

    struct KYCData {
        bool emailVerified;
        bool googleVerified;
        bool xVerified;
        bool instagramVerified;
        bool coinbaseVerified;
        uint256 stakedAmount;
        uint64 stakedAt;
        uint64 cooldownStartedAt;
        bool slashed;
        uint16 kycScore;
        uint8 kycLevel;
        uint64 emailExpiresAt;
        uint64 googleExpiresAt;
        uint64 xExpiresAt;
        uint64 instagramExpiresAt;
    }

    /// @notice Oracle submits a verified attestation for an agent
    function submitVerification(bytes32 fingerprint, VerificationType vType, bytes32 proofHash) external;

    /// @notice Verify Coinbase on-chain attestation for an agent
    function verifyCoinbase(bytes32 fingerprint, bytes32 attestationId) external;

    /// @notice Stake 100 USDC for an agent (caller must have approved USDC)
    function stake(bytes32 fingerprint) external;

    /// @notice Stake on behalf of an agent (called by FeeCollector during bundled registration)
    function stakeFor(bytes32 fingerprint, address staker) external;

    /// @notice Slash an agent's stake (sends USDC to treasury)
    function slash(bytes32 fingerprint) external;

    /// @notice Start 7-day withdrawal cooldown (agent must be dead)
    function initiateWithdraw(bytes32 fingerprint) external;

    /// @notice Withdraw staked USDC after cooldown
    function withdraw(bytes32 fingerprint) external;

    /// @notice Refresh expired verifications (anyone can call)
    function refreshExpired(bytes32 fingerprint) external;

    /// @notice Get full KYC data for an agent
    function getKYC(bytes32 fingerprint) external view returns (KYCData memory);

    /// @notice Get KYC score for an agent
    function getScore(bytes32 fingerprint) external view returns (uint16);

    /// @notice Get KYC level for an agent
    function getLevel(bytes32 fingerprint) external view returns (uint8);

    /// @notice Check if a specific verification has expired
    function isExpired(bytes32 fingerprint, VerificationType vType) external view returns (bool);
}
