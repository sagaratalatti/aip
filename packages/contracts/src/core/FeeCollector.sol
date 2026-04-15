// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IFeeCollector} from "../interfaces/IFeeCollector.sol";
import {IAgentRegistry} from "../interfaces/IAgentRegistry.sol";
import {IAgentKYC} from "../interfaces/IAgentKYC.sol";
import {Constants} from "../utils/Constants.sol";
import {Errors} from "../utils/Errors.sol";
import {Events} from "../utils/Events.sol";

/// @title FeeCollector
/// @notice Wraps AgentRegistry — collects USDC registration fee before forwarding agent creation.
///         This is the sole entry point for registration. AgentRegistry requires REGISTRAR_ROLE.
contract FeeCollector is IFeeCollector, AccessControl {
    using SafeERC20 for IERC20;

    IERC20 public immutable usdc;
    IAgentRegistry public immutable registry;
    IAgentKYC public agentKYC;

    uint256 public registrationFee;
    address public treasury;

    constructor(address _usdc, address _registry, address _treasury) {
        if (_usdc == address(0) || _registry == address(0) || _treasury == address(0)) {
            revert Errors.ZeroAddress();
        }

        usdc = IERC20(_usdc);
        registry = IAgentRegistry(_registry);
        registrationFee = Constants.DEFAULT_REGISTRATION_FEE;
        treasury = _treasury;

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    /// @notice Set AgentKYC reference (for bundled staking). Called after AgentKYC is deployed.
    function setAgentKYC(address _agentKYC) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (_agentKYC == address(0)) revert Errors.ZeroAddress();
        agentKYC = IAgentKYC(_agentKYC);
    }

    /// @inheritdoc IFeeCollector
    function createAgent(
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint) {
        _collectFee(msg.sender, registrationFee);

        fingerprint = registry.createAgentFor(
            msg.sender, soulHash, identityHash, modelConfig, ownerDID, salt, metadataURI
        );

        emit Events.RegistrationFeePaid(fingerprint, msg.sender, registrationFee);
    }

    /// @inheritdoc IFeeCollector
    function createAgentFor(
        address recipient,
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint) {
        if (recipient == address(0)) revert Errors.ZeroAddress();
        _collectFee(msg.sender, registrationFee);

        fingerprint = registry.createAgentFor(
            recipient, soulHash, identityHash, modelConfig, ownerDID, salt, metadataURI
        );

        emit Events.RegistrationFeePaid(fingerprint, msg.sender, registrationFee);
    }

    /// @inheritdoc IFeeCollector
    function createAgentWithStake(
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint) {
        _collectFee(msg.sender, registrationFee);

        fingerprint = registry.createAgentFor(
            msg.sender, soulHash, identityHash, modelConfig, ownerDID, salt, metadataURI
        );

        // Transfer stake amount from user to AgentKYC
        usdc.safeTransferFrom(msg.sender, address(agentKYC), Constants.DEFAULT_STAKE_AMOUNT);
        agentKYC.stakeFor(fingerprint, msg.sender);

        emit Events.RegistrationFeePaid(fingerprint, msg.sender, registrationFee + Constants.DEFAULT_STAKE_AMOUNT);
    }

    /// @inheritdoc IFeeCollector
    function createAgentForWithStake(
        address recipient,
        bytes32 soulHash,
        bytes32 identityHash,
        bytes32 modelConfig,
        string calldata ownerDID,
        bytes32 salt,
        string calldata metadataURI
    ) external returns (bytes32 fingerprint) {
        if (recipient == address(0)) revert Errors.ZeroAddress();
        _collectFee(msg.sender, registrationFee);

        fingerprint = registry.createAgentFor(
            recipient, soulHash, identityHash, modelConfig, ownerDID, salt, metadataURI
        );

        usdc.safeTransferFrom(msg.sender, address(agentKYC), Constants.DEFAULT_STAKE_AMOUNT);
        agentKYC.stakeFor(fingerprint, msg.sender);

        emit Events.RegistrationFeePaid(fingerprint, msg.sender, registrationFee + Constants.DEFAULT_STAKE_AMOUNT);
    }

    /// @inheritdoc IFeeCollector
    function setRegistrationFee(uint256 newFee) external onlyRole(Constants.GOVERNANCE_ROLE) {
        uint256 oldFee = registrationFee;
        registrationFee = newFee;
        emit Events.RegistrationFeeUpdated(oldFee, newFee);
    }

    /// @inheritdoc IFeeCollector
    function setTreasury(address newTreasury) external onlyRole(Constants.GOVERNANCE_ROLE) {
        if (newTreasury == address(0)) revert Errors.ZeroAddress();
        address oldTreasury = treasury;
        treasury = newTreasury;
        emit Events.TreasuryUpdated(oldTreasury, newTreasury);
    }

    /// @inheritdoc IFeeCollector
    function withdraw() external onlyRole(Constants.GOVERNANCE_ROLE) {
        uint256 balance = usdc.balanceOf(address(this));
        if (balance == 0) revert Errors.InsufficientBalance(1, 0);
        usdc.safeTransfer(treasury, balance);
        emit Events.TreasuryWithdrawal(treasury, balance);
    }

    /// @inheritdoc IFeeCollector
    function withdrawAmount(uint256 amount) external onlyRole(Constants.GOVERNANCE_ROLE) {
        uint256 balance = usdc.balanceOf(address(this));
        if (balance < amount) revert Errors.InsufficientBalance(amount, balance);
        usdc.safeTransfer(treasury, amount);
        emit Events.TreasuryWithdrawal(treasury, amount);
    }

    /// @dev Collect fee via transferFrom
    function _collectFee(address payer, uint256 amount) internal {
        uint256 allowance = usdc.allowance(payer, address(this));
        if (allowance < amount) revert Errors.InsufficientAllowance(amount, allowance);
        usdc.safeTransferFrom(payer, address(this), amount);
    }
}
