// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IAgentKYC} from "../interfaces/IAgentKYC.sol";
import {IAgentIdentity} from "../interfaces/IAgentIdentity.sol";
import {Constants} from "../utils/Constants.sol";
import {Errors} from "../utils/Errors.sol";
import {Events} from "../utils/Events.sol";

/// @title AgentKYC
/// @notice Tracks KYC verifications, computes scores (0-1000), manages USDC staking with lock-and-slash.
contract AgentKYC is IAgentKYC, AccessControl {
    using SafeERC20 for IERC20;

    IAgentIdentity public immutable agentIdentity;
    IERC20 public immutable usdc;
    address public immutable agentRegistry;
    address public treasury;

    mapping(bytes32 => KYCData) private _kycData;
    mapping(bytes32 => bool) private _usedProofs;

    constructor(
        address _agentIdentity,
        address _usdc,
        address _agentRegistry,
        address _treasury
    ) {
        if (_agentIdentity == address(0) || _usdc == address(0) || _agentRegistry == address(0) || _treasury == address(0)) {
            revert Errors.ZeroAddress();
        }

        agentIdentity = IAgentIdentity(_agentIdentity);
        usdc = IERC20(_usdc);
        agentRegistry = _agentRegistry;
        treasury = _treasury;

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    // --- Verification ---

    /// @inheritdoc IAgentKYC
    function submitVerification(
        bytes32 fingerprint,
        VerificationType vType,
        bytes32 proofHash
    ) external onlyRole(Constants.ORACLE_ROLE) {
        if (!agentIdentity.agentExists(fingerprint)) revert Errors.AgentNotFound(fingerprint);
        if (_usedProofs[proofHash]) revert Errors.ProofAlreadyUsed(proofHash);

        _usedProofs[proofHash] = true;
        KYCData storage d = _kycData[fingerprint];
        uint64 expiresAt = uint64(block.timestamp + Constants.VERIFICATION_EXPIRY);

        if (vType == VerificationType.EMAIL) {
            d.emailVerified = true;
            d.emailExpiresAt = expiresAt;
        } else if (vType == VerificationType.GOOGLE) {
            d.googleVerified = true;
            d.googleExpiresAt = expiresAt;
        } else if (vType == VerificationType.X) {
            d.xVerified = true;
            d.xExpiresAt = expiresAt;
        } else if (vType == VerificationType.INSTAGRAM) {
            d.instagramVerified = true;
            d.instagramExpiresAt = expiresAt;
        } else if (vType == VerificationType.COINBASE) {
            d.coinbaseVerified = true;
            // Coinbase has its own expiry mechanism
        } else {
            revert Errors.InvalidVerificationType(uint8(vType));
        }

        _recomputeScore(fingerprint);

        emit Events.VerificationSubmitted(fingerprint, uint8(vType), proofHash);
    }

    /// @inheritdoc IAgentKYC
    function verifyCoinbase(bytes32 fingerprint, bytes32 /*attestationId*/) external view {
        if (!agentIdentity.agentExists(fingerprint)) revert Errors.AgentNotFound(fingerprint);
        revert("Coinbase on-chain verification not yet integrated");
    }

    // --- Staking ---

    /// @inheritdoc IAgentKYC
    function stake(bytes32 fingerprint) external {
        _requireOwner(fingerprint);
        if (!agentIdentity.agentExists(fingerprint)) revert Errors.AgentNotFound(fingerprint);

        IAgentIdentity.AgentData memory agentData = agentIdentity.getAgent(fingerprint);
        if (agentData.state != Constants.STATE_ACTIVE) revert Errors.AgentNotActive(fingerprint);

        KYCData storage d = _kycData[fingerprint];
        if (d.stakedAmount > 0) revert Errors.StakeAlreadyActive(fingerprint);

        usdc.safeTransferFrom(msg.sender, address(this), Constants.DEFAULT_STAKE_AMOUNT);
        d.stakedAmount = Constants.DEFAULT_STAKE_AMOUNT;
        d.stakedAt = uint64(block.timestamp);

        _recomputeScore(fingerprint);

        emit Events.Staked(fingerprint, msg.sender, Constants.DEFAULT_STAKE_AMOUNT);
    }

    /// @inheritdoc IAgentKYC
    function stakeFor(bytes32 fingerprint, address staker) external onlyRole(Constants.REGISTRAR_ROLE) {
        if (!agentIdentity.agentExists(fingerprint)) revert Errors.AgentNotFound(fingerprint);

        KYCData storage d = _kycData[fingerprint];
        if (d.stakedAmount > 0) revert Errors.StakeAlreadyActive(fingerprint);

        // FeeCollector already transferred USDC to this contract
        d.stakedAmount = Constants.DEFAULT_STAKE_AMOUNT;
        d.stakedAt = uint64(block.timestamp);

        _recomputeScore(fingerprint);

        emit Events.Staked(fingerprint, staker, Constants.DEFAULT_STAKE_AMOUNT);
    }

    /// @inheritdoc IAgentKYC
    function slash(bytes32 fingerprint) external onlyRole(Constants.GUARDIAN_ROLE) {
        KYCData storage d = _kycData[fingerprint];
        if (d.stakedAmount == 0) revert Errors.StakeNotFound(fingerprint);

        uint256 amount = d.stakedAmount;
        d.stakedAmount = 0;
        d.slashed = true;

        usdc.safeTransfer(treasury, amount);

        _recomputeScore(fingerprint);

        emit Events.StakeSlashedEvent(fingerprint, amount, treasury);
    }

    /// @inheritdoc IAgentKYC
    function initiateWithdraw(bytes32 fingerprint) external {
        _requireOwner(fingerprint);

        KYCData storage d = _kycData[fingerprint];
        if (d.slashed) revert Errors.StakeSlashed(fingerprint);
        if (d.stakedAmount == 0) revert Errors.StakeNotFound(fingerprint);

        IAgentIdentity.AgentData memory agentData = agentIdentity.getAgent(fingerprint);
        if (agentData.state != Constants.STATE_DEAD) revert Errors.AgentNotDead(fingerprint);

        d.cooldownStartedAt = uint64(block.timestamp);

        emit Events.CooldownStarted(fingerprint, uint64(block.timestamp + Constants.STAKE_COOLDOWN));
    }

    /// @inheritdoc IAgentKYC
    function withdraw(bytes32 fingerprint) external {
        _requireOwner(fingerprint);

        KYCData storage d = _kycData[fingerprint];
        if (d.slashed) revert Errors.StakeSlashed(fingerprint);
        if (d.stakedAmount == 0) revert Errors.StakeNotFound(fingerprint);
        if (d.cooldownStartedAt == 0) revert Errors.CooldownNotStarted(fingerprint);

        uint256 elapsed = block.timestamp - d.cooldownStartedAt;
        if (elapsed < Constants.STAKE_COOLDOWN) {
            revert Errors.CooldownNotElapsed(fingerprint, Constants.STAKE_COOLDOWN - elapsed);
        }

        uint256 amount = d.stakedAmount;
        d.stakedAmount = 0;
        d.cooldownStartedAt = 0;

        usdc.safeTransfer(msg.sender, amount);

        _recomputeScore(fingerprint);

        emit Events.StakeWithdrawn(fingerprint, msg.sender, amount);
    }

    // --- Views ---

    /// @inheritdoc IAgentKYC
    function refreshExpired(bytes32 fingerprint) external {
        KYCData storage d = _kycData[fingerprint];
        bool changed = false;

        if (d.emailVerified && block.timestamp > d.emailExpiresAt) {
            d.emailVerified = false;
            emit Events.VerificationExpiredEvent(fingerprint, uint8(VerificationType.EMAIL));
            changed = true;
        }
        if (d.googleVerified && block.timestamp > d.googleExpiresAt) {
            d.googleVerified = false;
            emit Events.VerificationExpiredEvent(fingerprint, uint8(VerificationType.GOOGLE));
            changed = true;
        }
        if (d.xVerified && block.timestamp > d.xExpiresAt) {
            d.xVerified = false;
            emit Events.VerificationExpiredEvent(fingerprint, uint8(VerificationType.X));
            changed = true;
        }
        if (d.instagramVerified && block.timestamp > d.instagramExpiresAt) {
            d.instagramVerified = false;
            emit Events.VerificationExpiredEvent(fingerprint, uint8(VerificationType.INSTAGRAM));
            changed = true;
        }

        if (changed) {
            _recomputeScore(fingerprint);
        }
    }

    /// @inheritdoc IAgentKYC
    function getKYC(bytes32 fingerprint) external view returns (KYCData memory) {
        return _kycData[fingerprint];
    }

    /// @inheritdoc IAgentKYC
    function getScore(bytes32 fingerprint) external view returns (uint16) {
        return _kycData[fingerprint].kycScore;
    }

    /// @inheritdoc IAgentKYC
    function getLevel(bytes32 fingerprint) external view returns (uint8) {
        return _kycData[fingerprint].kycLevel;
    }

    /// @inheritdoc IAgentKYC
    function isExpired(bytes32 fingerprint, VerificationType vType) external view returns (bool) {
        KYCData storage d = _kycData[fingerprint];
        if (vType == VerificationType.EMAIL) return d.emailVerified && block.timestamp > d.emailExpiresAt;
        if (vType == VerificationType.GOOGLE) return d.googleVerified && block.timestamp > d.googleExpiresAt;
        if (vType == VerificationType.X) return d.xVerified && block.timestamp > d.xExpiresAt;
        if (vType == VerificationType.INSTAGRAM) return d.instagramVerified && block.timestamp > d.instagramExpiresAt;
        return false;
    }

    // --- Internal ---

    function _recomputeScore(bytes32 fingerprint) internal {
        KYCData storage d = _kycData[fingerprint];
        uint16 score = 0;

        if (d.emailVerified && block.timestamp <= d.emailExpiresAt) score += Constants.EMAIL_WEIGHT;
        if (d.googleVerified && block.timestamp <= d.googleExpiresAt) score += Constants.GOOGLE_WEIGHT;
        if (d.xVerified && block.timestamp <= d.xExpiresAt) score += Constants.X_WEIGHT;
        if (d.instagramVerified && block.timestamp <= d.instagramExpiresAt) score += Constants.INSTAGRAM_WEIGHT;
        if (d.coinbaseVerified) score += Constants.COINBASE_WEIGHT;
        if (d.stakedAmount >= Constants.DEFAULT_STAKE_AMOUNT && !d.slashed) score += Constants.STAKING_WEIGHT;

        d.kycScore = score;

        if (score >= Constants.KYC_LEVEL_3_THRESHOLD) d.kycLevel = 3;
        else if (score >= Constants.KYC_LEVEL_2_THRESHOLD) d.kycLevel = 2;
        else if (score >= Constants.KYC_LEVEL_1_THRESHOLD) d.kycLevel = 1;
        else d.kycLevel = 0;

        emit Events.KYCScoreUpdated(fingerprint, score, d.kycLevel);
    }

    function _requireOwner(bytes32 fingerprint) internal view {
        uint256 tokenId = uint256(fingerprint);
        try IERC721(agentRegistry).ownerOf(tokenId) returns (address owner) {
            if (owner != msg.sender) revert Errors.UnauthorizedCaller();
        } catch {
            revert Errors.AgentNotFound(fingerprint);
        }
    }
}
