// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

library Errors {
    error InvalidFingerprint();
    error InvalidDID();
    error InvalidSoulHash();
    error InvalidIdentityHash();
    error InvalidModelConfig();
    error InvalidSalt();
    error AgentNotFound(bytes32 fingerprint);
    error AgentAlreadyExists(bytes32 fingerprint);
    error TransferRestricted();
    error InvalidStateTransition(uint8 from, uint8 to);
    error AgentNotActive(bytes32 fingerprint);
    error AgentSuspended(bytes32 fingerprint);
    error AgentDead(bytes32 fingerprint);
    error UnauthorizedCaller();
    error ScoreOutOfRange(uint256 score);
    error InvalidMetricId(uint256 metricId);
    error DisputeAlreadyFiled(bytes32 fingerprint);
    error DisputeReviewPeriodActive(bytes32 fingerprint);
    error AppealWindowExpired(bytes32 fingerprint);
    error ZeroAddress();
    error InsufficientAllowance(uint256 required, uint256 actual);
    error InsufficientBalance(uint256 required, uint256 actual);
    error RegistrationFeeFailed();
    error StakeAlreadyActive(bytes32 fingerprint);
    error StakeNotFound(bytes32 fingerprint);
    error StakeSlashed(bytes32 fingerprint);
    error CooldownNotElapsed(bytes32 fingerprint, uint256 remainingSeconds);
    error CooldownNotStarted(bytes32 fingerprint);
    error VerificationExpired(bytes32 fingerprint, uint8 verificationType);
    error ProofAlreadyUsed(bytes32 proofHash);
    error InvalidVerificationType(uint8 verificationType);
    error AgentNotDead(bytes32 fingerprint);
    error TransferFailed();
}
